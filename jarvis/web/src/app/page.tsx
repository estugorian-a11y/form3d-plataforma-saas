import { redirect } from "next/navigation";
import { Jarvis } from "@/client/jarvis";
import { getOwner, signOut } from "@/server/auth";
import { env } from "@/server/env";
import { listMessages } from "@/server/messages";
import { getSettings } from "@/server/settings";

async function leave() {
  "use server";
  await signOut({ redirectTo: "/entrar" });
}

export default async function Home() {
  if (!(await getOwner())) redirect("/entrar");
  const [settings, messages] = await Promise.all([getSettings(), listMessages(50)]);
  return <Jarvis settings={settings} messages={messages} aiReady={Boolean(env.groq().key)} signOut={leave} />;
}
