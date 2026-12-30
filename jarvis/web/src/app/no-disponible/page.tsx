import type { Metadata } from "next";
import { headers } from "next/headers";

export const metadata: Metadata = { title: "Jarvis no está disponible aquí" };

export default async function Unavailable() {
  await headers();
  return (
    <main className="card-page">
      <div className="card">
        <h1>Jarvis solo funciona en Mac y iPad</h1>
        <p>Abre esta misma dirección desde uno de esos aparatos.</p>
      </div>
    </main>
  );
}
