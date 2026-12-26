"use server";

import { cookies } from "next/headers";
import { z } from "zod";
import { clientIp } from "@/server/auth";
import { publicAction } from "@/server/http/action";
import { unlockCookie, unlockShareLink } from "@/server/services/share";

export const unlockShare = publicAction(z.object({ token: z.string().max(64), password: z.string().min(1, "Enter the password.").max(100) }), async ({ token, password }) => {
  const { id, proof } = await unlockShareLink(token, password, await clientIp());
  (await cookies()).set(unlockCookie(id), proof, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 7 * 86_400 });
});
