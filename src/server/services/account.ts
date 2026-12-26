import "server-only";
import { z } from "zod";
import { db } from "@/db/client";
import { appUrl } from "@/lib/env";
import { notificationPreferencesSchema } from "@/lib/notifications";
import { AppError, notFound } from "@/lib/result";
import type { SessionUser } from "../auth/session";
import { hashPassword, randomToken, sha256, verifyPassword } from "../crypto";
import { sendMail } from "../mail";
import { rateLimit } from "../rate-limit";

const email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email("Enter a valid email address.").max(254));
export const newPassword = z.string().min(10, "Use at least 10 characters.").max(200, "Use up to 200 characters.");

export const signUpSchema = z.object({ name: z.string().trim().min(1, "Enter your name.").max(80), email, password: newPassword });
export const emailSchema = z.object({ email });
export const resetPasswordSchema = z.object({ token: z.string().min(20).max(100), password: newPassword });
export const changePasswordSchema = z.object({ current: z.string().max(200), next: newPassword });
export const profileSchema = z.object({
  name: z.string().trim().min(1, "Enter your name.").max(80),
  theme: z.enum(["light", "dark", "system"]),
  unit: z.enum(["mm", "cm", "m", "in", "ft"]),
});

type Purpose = "verify" | "reset";
const LIFETIME_MINUTES: Record<Purpose, number> = { verify: 24 * 60, reset: 60 };

/** Issues a one-time token, replacing earlier ones for the same purpose. Only its hash is stored. */
async function issueToken(purpose: Purpose, address: string): Promise<string> {
  const token = randomToken();
  const identifier = `${purpose}:${address}`;
  await db.$transaction([
    db.verificationToken.deleteMany({ where: { identifier } }),
    db.verificationToken.create({ data: { identifier, token: sha256(token), expires: new Date(Date.now() + LIFETIME_MINUTES[purpose] * 60_000) } }),
  ]);
  return token;
}

/** Deletes the token as it is read, so it cannot be used twice. */
async function consumeToken(purpose: Purpose, token: string): Promise<string> {
  const { count, row } = await db.$transaction(async (tx) => {
    const found = await tx.verificationToken.findUnique({ where: { token: sha256(token) } });
    const deleted = found ? await tx.verificationToken.deleteMany({ where: { token: found.token } }) : { count: 0 };
    return { row: found, count: deleted.count };
  });
  if (!row || !count || row.expires < new Date() || !row.identifier.startsWith(`${purpose}:`)) {
    throw new AppError("VALIDATION", "This link has expired or was already used. Request a new one.");
  }
  return row.identifier.slice(purpose.length + 1);
}

export async function signUp(input: z.output<typeof signUpSchema>, ip: string) {
  await rateLimit(`signup:${ip}`, 10, 3600);
  const passwordHash = await hashPassword(input.password);
  if (await db.user.findUnique({ where: { email: input.email }, select: { id: true } })) {
    throw new AppError("CONFLICT", "An account with this email already exists. Sign in instead.", { email: "This email is already registered." });
  }
  const user = await db.user.create({ data: { name: input.name, email: input.email, passwordHash } });
  await sendVerification(user.email);
  return user;
}

export async function sendVerification(address: string): Promise<boolean> {
  await rateLimit(`verify:${address}`, 4, 3600);
  const token = await issueToken("verify", address);
  return sendMail({
    to: address,
    subject: "Confirm your email address",
    body: ["Confirm that this address belongs to you. The link works for 24 hours."],
    action: { label: "Confirm email", url: appUrl(`/verify-email?token=${token}`) },
  });
}

export async function verifyEmail(token: string): Promise<void> {
  const address = await consumeToken("verify", token);
  await db.user.updateMany({ where: { email: address }, data: { emailVerified: new Date() } });
}

/** Always succeeds from the caller's point of view, so it cannot be used to find out who has an account. */
export async function requestPasswordReset(address: string, ip: string): Promise<void> {
  await rateLimit(`reset:ip:${ip}`, 10, 3600);
  await rateLimit(`reset:${address}`, 4, 3600);
  const user = await db.user.findUnique({ where: { email: address }, select: { id: true } });
  if (!user) return;
  const token = await issueToken("reset", address);
  await sendMail({
    to: address,
    subject: "Reset your password",
    body: ["Choose a new password with the link below. It works for one hour.", "If you did not ask for this, you can ignore this message."],
    action: { label: "Reset password", url: appUrl(`/reset-password?token=${token}`) },
  });
}

/** Also signs out every device, since a reset often means someone else had access. */
export async function resetPassword(input: z.output<typeof resetPasswordSchema>): Promise<void> {
  const address = await consumeToken("reset", input.token);
  const passwordHash = await hashPassword(input.password);
  const user = await db.user.update({ where: { email: address }, data: { passwordHash, emailVerified: new Date() } });
  await db.session.deleteMany({ where: { userId: user.id } });
}

export async function changePassword(user: SessionUser, input: z.output<typeof changePasswordSchema>): Promise<void> {
  await rateLimit(`password:${user.id}`, 10, 600);
  const { passwordHash } = await db.user.findUniqueOrThrow({ where: { id: user.id }, select: { passwordHash: true } });
  if (passwordHash && !(await verifyPassword(input.current, passwordHash))) {
    throw new AppError("VALIDATION", "Your current password is not correct.", { current: "This password is not correct." });
  }
  await db.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(input.next) } });
  await db.session.deleteMany({ where: { userId: user.id, id: { not: user.sessionId } } });
}

export async function updateProfile(user: SessionUser, input: z.output<typeof profileSchema>): Promise<void> {
  await db.user.update({
    where: { id: user.id },
    data: { name: input.name, theme: input.theme, preferredUnit: input.unit.toUpperCase() as "CM" },
  });
}

export async function updateNotifications(user: SessionUser, input: z.output<typeof notificationPreferencesSchema>): Promise<void> {
  await db.user.update({ where: { id: user.id }, data: { notificationPreferences: input } });
}

export async function listSessions(user: SessionUser) {
  const rows = await db.session.findMany({ where: { userId: user.id, expires: { gt: new Date() } }, orderBy: { lastSeenAt: "desc" } });
  return rows.map((row) => ({ id: row.id, userAgent: row.userAgent ?? "", lastSeenAt: row.lastSeenAt, createdAt: row.createdAt, current: row.id === user.sessionId }));
}

export async function revokeSession(user: SessionUser, id: string): Promise<void> {
  const { count } = await db.session.deleteMany({ where: { id, userId: user.id } });
  if (!count) throw notFound("session");
}

export const listAccounts = (user: SessionUser) => db.account.findMany({ where: { userId: user.id }, select: { provider: true, id: true } });
