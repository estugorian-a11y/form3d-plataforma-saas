# Jarvis

Asistente personal para Mac y iPad. Es independiente de FORM3D: tiene su propio código, base de datos y despliegue.

- Diseño: [`docs/superpowers/specs/2026-12-30-jarvis-design.md`](../docs/superpowers/specs/2026-12-30-jarvis-design.md)
- **Fase 1, hecha:** entrada con Google, chat, voz, memoria, clima y dos aplausos con la canción, con la app abierta.
- **Pendiente:** Gmail, Calendar, Docs y Drive (fase 2), app de Mac (fase 3), avisos y control del ordenador (fase 4).

## Ponerlo en marcha, gratis

No añadas tarjeta en ningún servicio. Las claves van en Vercel, nunca en este repositorio: es público.

1. **Vercel.** Crea un proyecto nuevo con este repositorio y elige `jarvis/web` como *Root Directory*. No reutilices el de FORM3D.
2. **Base de datos.** En ese proyecto, abre *Storage*, crea una base Neon con el plan gratuito y conéctala. Añade sola `DATABASE_URL`.
3. **Google.** En [console.cloud.google.com](https://console.cloud.google.com), crea un proyecto y, en *Google Auth Platform*, un cliente de tipo *Aplicación web*:
   - Dirección de retorno: `https://TU-DIRECCION.vercel.app/api/auth/callback/google`
   - En *Público*, añade tu correo como usuario de prueba.
   - Guarda el identificador y el secreto como `AUTH_GOOGLE_ID` y `AUTH_GOOGLE_SECRET`.
4. **Groq.** En [console.groq.com](https://console.groq.com), crea una clave gratuita y guárdala como `GROQ_API_KEY`. En *Data Controls*, activa *Zero Data Retention*.
5. **Las dos que faltan.** `OWNER_EMAIL` es tu correo de Google, el único que podrá entrar. `AUTH_SECRET` se genera con `openssl rand -base64 33`.
6. Vuelve a desplegar, abre la dirección en la Mac o el iPad y entra. En Ajustes está cómo instalarlo como app.

## Uso

- Pulsa **Activar** cada vez que abras Jarvis: los navegadores exigen un toque para usar micrófono y sonido.
- Da dos aplausos. Si no te oye, prueba la sensibilidad en Ajustes, con **Probar aplausos**.
- Di «recuerda que...» para guardar algo. En **Memoria** se ve, corrige, borra y descarga todo.

| Qué sale de tu aparato | A dónde |
|---|---|
| El audio mientras espera aplausos | A ningún sitio |
| Lo que dices después de «Te escucho» | Groq, para transcribirlo |
| Tus mensajes y los recuerdos relacionados | Groq, para responder |
| Tu ubicación, redondeada a 1 km más o menos | Open-Meteo, para el clima |

## Desarrollo

Necesita Node.js 22.12 y PostgreSQL 14 o posteriores.

```bash
cd jarvis/web
npm install
cp .env.example .env      # y rellénalo
node --env-file=.env scripts/migrate.mjs
npm run dev
```

| Orden | Para qué |
|---|---|
| `npm test` | Pruebas unitarias y de servidor. Usan la base `jarvis_test` |
| `npm run build && npm run test:e2e` | Pruebas de navegador. Usan la base `jarvis_e2e` |
| `npm run typecheck`, `npm run lint` | Comprobaciones estáticas |
| `node scripts/icons.mjs` | Vuelve a generar los iconos |

Ambas bases usan el usuario y la clave `jarvis`. Se cambian con `TEST_DATABASE_URL` y `E2E_DATABASE_URL`.
