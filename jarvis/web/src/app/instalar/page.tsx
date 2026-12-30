import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";

export const metadata: Metadata = { title: "Instalar Jarvis" };

export default async function Install() {
  // Leer la petición hace que la página se genere cada vez, y así sus scripts llevan el nonce de seguridad.
  await headers();
  return (
    <main className="card-page">
      <div className="card wide">
        <h1>Instala Jarvis como app</h1>
        <div className="columns">
          <section>
            <h2>En la Mac</h2>
            <p>Con Safari (macOS Sonoma o posterior): menú Archivo, Añadir al Dock.</p>
            <p>Con Chrome: menú de tres puntos, Enviar, guardar y compartir, Instalar página como app.</p>
          </section>
          <section>
            <h2>En el iPad</h2>
            <p>Abre esta web en Safari, toca Compartir y elige Añadir a pantalla de inicio.</p>
            <p>Al abrirla por primera vez tendrás que entrar de nuevo y permitir el micrófono.</p>
          </section>
        </div>
        <p className="hint">Para oír los aplausos, Jarvis tiene que estar abierto y activado.</p>
        <Link className="button" href="/">
          Volver a Jarvis
        </Link>
      </div>
    </main>
  );
}
