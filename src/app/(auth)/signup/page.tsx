import type { Metadata } from "next";
import { SignInPage } from "@/features/account/sign-in-page";

export const metadata: Metadata = { title: "Create an account" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  return <SignInPage mode="sign-up" params={await searchParams} />;
}
