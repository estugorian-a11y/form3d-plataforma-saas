import type { Metadata } from "next";
import { SignInPage } from "@/features/account/sign-in-page";

export const metadata: Metadata = { title: "Sign in" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  return <SignInPage mode="sign-in" params={await searchParams} />;
}
