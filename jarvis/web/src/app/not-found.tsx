import Link from "next/link";

export default function NotFound() {
  return (
    <main className="card-page">
      <div className="card">
        <h1>Aquí no hay nada</h1>
        <p>Esa dirección no existe.</p>
        <Link className="button" href="/">
          Volver a Jarvis
        </Link>
      </div>
    </main>
  );
}
