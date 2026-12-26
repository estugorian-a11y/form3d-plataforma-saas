"use server";

import { AuthError } from "next-auth";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { notificationPreferencesSchema } from "@/lib/notifications";
import { AppError } from "@/lib/result";
import { safeNextPath } from "@/utils/safe-path";
import { clientIp, signIn, signOut } from "@/server/auth";
import { configuredProviders, OAUTH_PROVIDERS } from "@/server/auth/providers";
import { publicAction, userAction } from "@/server/http/action";
import * as account from "@/server/services/account";

const next = z.string().max(500).optional();

async function startSession(email: string, password: string): Promise<void> {
  try {
    await signIn("credentials", { email, password, redirect: false });
  } catch (error) {
    if (error instanceof AuthError) {
      if ("code" in error && error.code === "rate_limited") throw new AppError("RATE_LIMITED", "Too many attempts. Wait ten minutes and try again.");
      throw new AppError("VALIDATION", "The email or password is not correct.");
    }
    throw error;
  }
}

export const signInWithPassword = publicAction(
  z.object({ email: z.string().trim().min(1, "Enter your email address.").max(254), password: z.string().min(1, "Enter your password.").max(200), next }),
  async (input) => {
    await startSession(input.email, input.password);
    redirect(safeNextPath(input.next) ?? "/start");
  },
);

export const signUpWithPassword = publicAction(account.signUpSchema.extend({ next }), async (input) => {
  await account.signUp(input, await clientIp());
  await startSession(input.email, input.password);
  redirect(safeNextPath(input.next) ?? "/start");
});

export const signInWithProvider = publicAction(z.object({ provider: z.enum(OAUTH_PROVIDERS), next }), async ({ provider, next: target }) => {
  if (!configuredProviders()[provider]) throw new AppError("UNAVAILABLE", "This sign-in method is not configured.");
  await signIn(provider, { redirectTo: safeNextPath(target) ?? "/start" });
});

export async function signOutAction(): Promise<void> {
  await signOut({ redirectTo: "/" });
}

export const requestPasswordReset = publicAction(account.emailSchema, async ({ email }) => account.requestPasswordReset(email, await clientIp()));

export const resetPassword = publicAction(account.resetPasswordSchema, async (input) => account.resetPassword(input));

export const resendVerification = userAction(z.object({}), async (_, user) => ({ sent: await account.sendVerification(user.email) }));

export const updateProfile = userAction(account.profileSchema, async (input, user) => {
  await account.updateProfile(user, input);
  (await cookies()).set("theme", input.theme, { path: "/", maxAge: 31_536_000, sameSite: "lax" });
  revalidatePath("/", "layout");
});

export const updateNotifications = userAction(notificationPreferencesSchema, async (input, user) => account.updateNotifications(user, input));

export const changePassword = userAction(account.changePasswordSchema, async (input, user) => {
  await account.changePassword(user, input);
  revalidatePath("/", "layout");
});

export const revokeSession = userAction(z.object({ id: z.string() }), async ({ id }, user) => {
  await account.revokeSession(user, id);
  revalidatePath("/", "layout");
});

export const confirmEmail = publicAction(z.object({ token: z.string().min(20).max(100) }), async ({ token }) => account.verifyEmail(token));
