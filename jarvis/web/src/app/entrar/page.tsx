import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getOwner, signIn } from "@/server/auth";
import { env } from "@/server/env";

export const metadata: Metadata = { title: "Entrar en Jarvis" };

async function enter() {
  "use server";
  await signIn("google", { redirectTo: "/" });
}

export default async function SignIn({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await getOwner()) redirect("/");
  const { error } = await searchParams;
  const { clientId, clientSecret } = env.google();
  const ready = Boolean(clientId && clientSecret && env.owner());
  return (
    <main className="card-page">
      <div className="card">
        <h1 className="wordmark">Jarvis</h1>
        <p>Tu asistente personal. Solo entra la cuenta de Google de su dueño.</p>
        {error && (
          <p className="error" role="alert">
            {error === "AccessDenied" ? "Esa cuenta no es la de este Jarvis. Prueba con otra." : "No se ha podido entrar con Google. Prueba de nuevo."}
          </p>
        )}
        {ready ? (
          <form action={enter}>
            <button type="submit" className="button big">
              Entrar con Google
            </button>
          </form>
        ) : (
          <p className="error">Falta conectar Google en el servidor. Sigue la guía de jarvis/README.md.</p>
        )}
      </div>
    </main>
  );
}
