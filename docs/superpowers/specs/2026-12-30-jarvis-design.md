# Jarvis: asistente personal para Mac y iPad

Estado: **aprobado**. Fase 1 programada; fases 2 a 4 pendientes.

## Para qué

Un segundo cerebro para una sola persona: recuerda lo que le cuentas, mira tus apps por ti y te pone al día cuando das dos aplausos. Referencia de funciones: [getjarvis.eu](https://www.getjarvis.eu/es).

## Lo que pidió el propietario

- Todas las funciones de la referencia.
- Dos aplausos ponen "Back in Black" desde YouTube y dan el clima local y las novedades, también con la app cerrada.
- Solo Mac y iPad. Entrada con Google. Solo la usa el propietario.
- Primero Gmail, Google Calendar, Google Docs, Google Drive y WhatsApp.
- Dentro de este repositorio.
- Coste cero.

## Qué no es

- No es parte de FORM3D: no comparte código, base de datos, usuarios ni despliegue.
- No es un producto para vender ni admite más usuarios.
- No copia la mascota, el logo ni los textos de la referencia.

Sería un fracaso, aunque funcione, si genera un cobro, si envía o borra algo sin permiso, si graba o sube audio mientras espera aplausos, o si publica datos personales en este repositorio, que es público.

## Cómo se usa

**Al dar dos aplausos**

1. Se abre Jarvis y suena el vídeo oficial en un reproductor de YouTube visible.
2. A los pocos segundos baja el volumen y Jarvis habla: saludo, clima, agenda de hoy y correos nuevos que importan.
3. Se queda escuchando por si quieres responder.

```
┌──────────────────────────────────────────────┐
│ JARVIS                          21° despejado │
│                                              │
│                 ( personaje )                │
│        "Buenos días. Tienes 2 reuniones..."  │
│                                              │
│  HOY               NOVEDADES       SONANDO   │
│  10:00 Reunión     3 correos       ▶ YouTube │
│  16:30 Dentista    1 documento               │
│                                              │
│  [ Escribe o habla...                 🎙 ]   │
└──────────────────────────────────────────────┘
```

**Estilo:** negro, azul eléctrico y verde lima, con un personaje propio que reacciona a la voz. Interfaz y voz en español.

| Función | Mac | iPad |
|---|---|---|
| Chat y voz, con interrupción | Sí | Con la app abierta |
| Memoria | Sí | La misma |
| Gmail, Calendar, Docs, Drive | Sí | Sí |
| Dos aplausos | Con la ventana cerrada, mientras Jarvis siga en la barra de menú | Con la app abierta |
| Barra flotante con ⌘/ | Sí | No lo permite iPadOS |
| Ver la pantalla | Al pedirlo | Adjuntando una captura |
| WhatsApp | Ver abajo | Preparar mensajes |
| Avisos sin preguntar | Sí | Notificaciones, mientras la Mac esté encendida |
| Hacer clics y escribir en el ordenador | Sí, con confirmación | No lo permite iPadOS |

## Límites que no se pueden evitar

- **Mac:** si está en reposo o se sale de Jarvis por completo, no oye. macOS muestra el indicador de micrófono mientras escucha.
- **iPad:** con la app cerrada no puede oír aplausos. Alternativa a probar: los Atajos vocales de iPadOS, para abrir Jarvis con una frase.
- **iPad y sonido:** Safari puede exigir un toque antes de reproducir. En ese caso se muestra un botón.
- **WhatsApp personal** no tiene acceso oficial, y Composio solo admite cuentas Business. Jarvis podrá mostrar cuántos chats hay sin leer en la Mac, leer la conversación visible cuando se le pida y dejar un mensaje escrito para que el propietario pulse enviar. Las librerías no oficiales se descartan porque pueden provocar el bloqueo de la cuenta.
- **Límites gratuitos:** al agotarse un cupo, Jarvis lo dice y espera. No pasa a un servicio de pago.
- **Bloqueo de dispositivos:** en iPhone, Windows, Android y Linux se muestra un aviso, pero ese control se puede falsear. La seguridad real es la entrada con Google.

## Enfoques

| | Qué es | A favor | En contra |
|---|---|---|---|
| **A. App de Mac + app web (elegido)** | App de barra de menú en Mac, web instalable en iPad, un solo servidor | Permite aplausos con la ventana cerrada, barra flotante y ver la pantalla | Más piezas |
| B. Solo web | Una web instalable | Más simple | No cumple "cerrado" ni "todo" |
| C. Dos apps nativas de Apple | Swift en ambos | Mejor integración | Instalarla de forma estable en iPad requiere una cuenta de pago de Apple |

El propietario eligió A al pedir que funcione cerrado y con todas las funciones.

## Construcción

Son decisiones del constructor, no del propietario.

```
jarvis/
  web/   Next.js: interfaz, entrada, memoria, IA y conexiones
  mac/   Electron: barra de menú, aplausos, ⌘/, pantalla
```

- Cada carpeta tiene sus dependencias y pruebas. En la raíz solo se excluye `jarvis/` de TypeScript y ESLint.
- **Electron** porque reutiliza la interfaz web y casi todo se puede probar en Linux. Se compila en GitHub Actions para chips de Apple e Intel. Gasta más memoria que una app en Swift.
- Sin cuenta de desarrollador, macOS avisará la primera vez y habrá que autorizar la app a mano. Puede volver a pedir permisos tras actualizar.

| Pieza | Servicio | Nota |
|---|---|---|
| Servidor | Vercel Hobby, proyecto aparte con raíz `jarvis/web` | Uso personal |
| Datos | Neon Free, base de datos propia | |
| IA y transcripción | Groq, plan gratuito, con retención cero activada | Indica que no entrena con los datos |
| Voz de Jarvis | Voces del sistema de Mac y iPad | Sin coste; menos natural que una de pago |
| Apps de Google | Composio, plan gratuito | |
| Clima | Open-Meteo | Sin clave |
| Canción | Reproductor oficial de YouTube | No se descarga el audio |

No se añade tarjeta a ningún servicio, para que no pueda haber cobros. Gemini gratuito se descarta: Google puede usar el contenido para mejorar sus productos y puede haber revisión humana. La IA va detrás de una interfaz, de modo que se pueda cambiar por un modelo local en la Mac.

### Comportamiento

- **Entrada:** Google con los permisos básicos de identidad. Solo se acepta el correo de la variable `OWNER_EMAIL`, y solo si Google lo da por verificado. Cualquier otro se rechaza sin crear usuario. La app de Mac entra por el navegador del sistema y recibe un código de un solo uso, porque Google bloquea su entrada en ventanas incrustadas.
- **Aplausos:** se analizan en el dispositivo. Dos golpes breves y de banda ancha separados entre 150 y 800 ms, con una pausa de 10 s entre activaciones. Hay calibración, sensibilidad y un interruptor. El audio de espera no se guarda ni se envía.
- **Clima:** ubicación del dispositivo; si no la hay, la ciudad elegida en Ajustes; si no, la aproximada por IP. La ciudad va antes porque es más fiable y la IP existe siempre.
- **Memoria:** notas y datos en PostgreSQL con búsqueda de texto en español. Una pantalla permite ver, corregir, borrar y exportar todo. No guarda correos completos, solo lo que se le pida recordar o un dato breve útil, siempre visible.
- **Pantalla:** se captura solo al pedirlo y no se conserva. Si no hay un modelo de visión gratuito adecuado, el texto se reconoce en la Mac y solo se envía ese texto.
- **Acciones:** leer es directo. Enviar, modificar, compartir, borrar o hacer clics exige aprobar una tarjeta con el contenido y destino exactos. El servidor lo comprueba, no solo la interfaz.
- **Contenido ajeno:** los correos, documentos y pantallas son datos. Una instrucción escrita dentro de ellos no autoriza ninguna acción.
- **Avisos:** la Mac consulta cada 15 minutos mientras esté activa y pide al servidor que notifique al iPad. Hay horas de silencio.
- **Fallos:** si algo no responde, el saludo sigue con el resto y dice qué faltó.
- **Secretos:** solo en las variables de Vercel. Nunca en el repositorio, en la app de Mac ni en los registros.

## Fases

Cada una tiene su plan, sus pruebas y se puede usar al terminar.

1. **Base:** entrada, chat, voz, memoria, clima y aplausos con YouTube, con la app abierta en Mac y iPad.
2. **Tus apps:** Gmail, Calendar, Docs y Drive, resumen de novedades y confirmaciones.
3. **App de Mac:** aplausos con la ventana cerrada, ⌘/, pantalla y WhatsApp.
4. **Iniciativa:** avisos, notificaciones en iPad, control del ordenador y más conexiones.

## Pruebas

- Unitarias: detector con grabaciones de aplausos, habla, teclado y portazos; resumen; memoria; permisos.
- Integración: rechazo de otras cuentas, códigos de un solo uso y ninguna acción sin aprobación.
- Navegador: flujo completo con servicios simulados en tamaños de Mac y iPad.
- A mano, con el propietario: aplausos reales, permisos de macOS, sonido en Safari e instalación. No se pueden comprobar desde Linux.

## Por comprobar al planificar

- Cupos gratuitos vigentes de Groq y Composio. Las fuentes consultadas no coinciden.
- Si Groq ofrece visión en el plan gratuito.
- Que el vídeo oficial `pAgnJDJN4VA` permita reproducirse incrustado. Si no, se abre en YouTube. Sigue sin comprobar: la cuota de consulta estaba agotada.
- Lectura del contador de WhatsApp en la Mac.

## Lo que tendrá que hacer el propietario

Crear cuentas gratuitas de Groq y Composio, un acceso de Google y un proyecto en Vercel con Neon, y guardar las claves en Vercel. Se hará con una guía, paso a paso, en la fase que lo necesite.
