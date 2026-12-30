"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="card-page">
      <div className="card">
        <h1>Jarvis no ha podido abrirse</h1>
        <p>Puede que la base de datos no responda. Tus recuerdos no se han perdido por esto.</p>
        <button type="button" className="button" onClick={reset}>
          Probar de nuevo
        </button>
      </div>
    </main>
  );
}
