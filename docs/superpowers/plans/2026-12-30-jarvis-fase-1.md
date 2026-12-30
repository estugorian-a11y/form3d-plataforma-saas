# Jarvis, fase 1: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Web instalable en Mac y iPad, solo para su propietario, con chat, voz, memoria, clima y dos aplausos que ponen la canción y dan el resumen.

**Architecture:** Proyecto Next.js autónomo en `jarvis/web`. El servidor guarda memoria en PostgreSQL y habla con Groq y Open-Meteo. El navegador captura el micrófono una sola vez y de ese flujo salen el detector de aplausos y la grabación de voz.

**Tech Stack:** Next.js 16, React 19, TypeScript, Auth.js 5 (JWT, sin tabla de usuarios), `pg`, Zod, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-30-jarvis-design.md`

**Execution:** nativa, en esta sesión; el propietario aprobó planificar y programar a la vez.

## Global Constraints

- Coste cero: sin tarjeta, sin servicio de pago de reserva.
- Repositorio público: ningún correo, clave ni dato personal en el código, las pruebas o los commits.
- Solo entra `OWNER_EMAIL`, con correo verificado por Google. Se comprueba al entrar y en cada petición.
- Aplausos: dos golpes separados entre 150 y 800 ms, pausa de 10 s. El audio de espera no se guarda ni se envía.
- Interfaz y voz en español. Negro, azul eléctrico y verde lima, con personaje propio.
- FORM3D no cambia, salvo excluir `jarvis/` de su TypeScript y ESLint.
- La IA puede guardar y buscar recuerdos, no borrarlos.

## Review Focus

1. Aplauso continuo (un vídeo, un público): no debe poner la canción. Tarea 2.
2. Falta una pieza (sin clave de Groq, sin clima, sin ubicación): el saludo sale igual y dice qué faltó. Tareas 4 y 5.
3. YouTube bloquea la reproducción o la inserción: aparece cómo ponerla a mano y Jarvis habla igual. Tarea 6.
4. Buscar sin tildes ("cumpleanos mama") encuentra "cumpleaños de mamá". Tarea 3.
5. Cambia `OWNER_EMAIL`: una sesión anterior deja de valer en la siguiente petición. Tarea 1.

## Files

```
jarvis/web/
  migrations/001_init.sql   scripts/migrate.mjs
  src/proxy.ts              dispositivo permitido y CSP
  src/lib/                  device, clap-detector, speech-segmenter, wav, sentences, types
  src/server/               env, db, auth, route, memories, messages, settings, weather, briefing, groq, chat
  src/app/                  páginas y /api
  src/client/               audio-engine, speaker, youtube, jarvis-provider, componentes
  tests/unit  tests/integration  tests/e2e
```

### Task 1: Base, entrada y dispositivo

**Produces:** `deviceFromUserAgent(ua: string): "mac" | "ipad" | "other"`; `isOwner(email, verified, owner): boolean`; `getOwner(): Promise<{email: string} | null>`; `ownerRoute(handler)`, que responde 401 sin sesión, 403 si el origen es otro y 400 si Zod rechaza.

- [x] Pruebas: `isOwner` rechaza otro correo, correo sin verificar y propietario vacío, e ignora mayúsculas. `deviceFromUserAgent` acepta Mac y iPad y rechaza iPhone, Android, Windows y Linux.
- [x] Pruebas de navegador: sin sesión `/` lleva a `/entrar`; una sesión de otro correo recibe 401 en `/api/memories`; Windows ve `/no-disponible`.
- [x] Implementar, excluir `jarvis/` en la raíz, comprobar que FORM3D sigue pasando `typecheck` y `lint`, commit.

### Task 2: Detector de aplausos y voz

**Produces:** `class ClapDetector { constructor(sampleRate, sensitivity?: number); process(samples: Float32Array): boolean; reset(): void }`; `class SpeechSegmenter { constructor(sampleRate); process(samples): "waiting" | "speaking" | "ended" | "silence" }`; `encodeWav(chunks: Float32Array[], sampleRate): ArrayBuffer` a 16 kHz mono.

- [x] Pruebas con señales generadas. Activan: dos aplausos a 200, 400 y 750 ms, también con ruido de fondo. No activan: uno solo, dos a 100 o 1000 ms, tres o más seguidos, voz, teclado, golpes graves. Una segunda pareja a los 5 s no activa; a los 11 s sí.
- [x] Confirmar tras 450 ms sin un tercer golpe (algo más si la pareja es lenta), para descartar aplausos continuos.
- [x] Implementar, commit.

### Task 3: Memoria

**Produces:** `createMemory({content, kind, source})`, `searchMemories(query, limit)`, `listMemories()`, `updateMemory(id, content)`, `deleteMemory(id)`; rutas `/api/memories`, `/api/memories/[id]`, `/api/memories/export`.

- [x] Pruebas contra PostgreSQL: búsqueda sin tildes y por raíz de palabra, consulta solo con palabras vacías, edición, borrado y exportación completa.
- [x] Implementar, commit.

### Task 4: Clima y resumen

**Produces:** `getWeather(where): Promise<Weather>`; `buildBriefing({now, timeZone, name, weather}): {greeting, spoken, missing}`; ruta `/api/briefing`.

- [x] Pruebas: orden ubicación, ciudad elegida por el usuario o IP según el spec; saludo por hora local; sin clima el texto lo dice.
- [x] Implementar, commit.

### Task 5: Conversación

**Produces:** `POST /api/chat`, que devuelve NDJSON con `text`, `memory`, `error` y `done`; `POST /api/transcribe`.

- [x] Pruebas con un Groq simulado: texto en partes, guardar un recuerdo mediante herramienta, 429 explicado como cupo agotado, sin clave explicado como no configurado, máximo de rondas de herramientas.
- [x] Implementar, commit.

### Task 6: Interfaz

- [x] Prueba de navegador con micrófono simulado que reproduce dos aplausos: la canción arranca, Jarvis habla y queda escuchando.
- [x] Pruebas: YouTube que falla, guardar y borrar un recuerdo, chat, sin errores de consola, tamaños de Mac y iPad.
- [x] Capturas revisadas, manifiesto e iconos, guía `jarvis/README.md`, commit y push.
