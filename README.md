# Helión · Sistema Conversacional

Asistente de voz web: hablas por el micro, un LLM responde y lo escuchas con una voz de
ElevenLabs. Pipeline **por turnos**: voz→texto (navegador) → LLM → texto→voz (ElevenLabs).

El asistente tiene **acceso a internet**: el LLM puede llamar a una herramienta de
búsqueda web (Tavily) cuando necesita datos actuales, vía _function calling_.

```
Navegador                         Servidor (Express)              APIs externas
─────────                         ──────────────────              ─────────────
🎤 Web Speech API (texto) ──POST /chat──► llm.js ───────────────► OpenAI / Grok
                                             ├── tools/search.js ─► Tavily (web)
                                             └── tts.js ─────────► ElevenLabs
🔊 reproduce audio  ◄────────── { text, audio(mp3 base64) }
```

## Estructura

```
voz_helion/
├── server/
│   ├── index.js     # Express: sirve el front y expone POST /chat
│   ├── llm.js       # LLM aislado + bucle de function calling (OpenAI hoy, Grok mañana)
│   ├── tts.js       # Llamada a ElevenLabs (voice_id fijo)
│   ├── sessions.js  # Historial en memoria por sesión (ventana + caducidad)
│   └── tools/
│       └── search.js # Herramienta de búsqueda web (Tavily) → acceso a internet
├── public/
│   ├── index.html   # UI: botón de micro + estado + registro
│   └── app.js       # Web Speech API + fetch a /chat + reproducir audio
├── .env.example     # Plantilla de variables (copiar a .env)
└── package.json
```

## Puesta en marcha

Requiere **Node 18+**.

```bash
npm install
cp .env.example .env      # y rellena tus API keys
npm run dev               # arranca en http://localhost:3000
```

Abre `http://localhost:3000` en **Chrome o Edge** (la Web Speech API no va fina en Firefox/Safari).

El backend **arranca aunque falten claves** (para poder desarrollar sin ellas):
- `GET /health` → estado de configuración (qué claves están puestas y si está listo).
- `POST /chat` sin claves → responde `503` con un mensaje claro de qué falta.
- Sin `TAVILY_API_KEY` funciona igual, pero **sin acceso a internet** (chat normal).

### Variables de entorno (`.env`)
- `OPENAI_API_KEY` — key del LLM. Para Grok: usa la de xAI y descomenta `LLM_BASE_URL`/`LLM_MODEL`.
- `ELEVENLABS_API_KEY` / `ELEVENLABS_VOICE_ID` — key y voz a reutilizar.
- `TAVILY_API_KEY` — búsqueda web (acceso a internet). Gratis en tavily.com.

> ⚠️ **`.env` no se sube nunca** (está en `.gitignore`). Cada persona tiene el suyo local.

---

## Cómo trabajamos (equipo de 4)

Reparto por módulos (cada uno es independiente, con una interfaz clara entre ellos):

| Área | Archivos | Responsable |
|------|----------|-------------|
| **Backend / orquestación** | `server/index.js`, infra, `.env` | _por asignar_ |
| **LLM / prompts** | `server/llm.js` | _por asignar_ |
| **Voz / TTS** | `server/tts.js` | _por asignar_ |
| **Frontend / UX** | `public/index.html`, `public/app.js` | _por asignar_ |

**Contrato entre módulos** (para trabajar en paralelo sin pisarse):
- `askLLM(messages)` → devuelve `string` (texto de la respuesta).
- `synthesize(text)` → devuelve `Buffer` (mp3).
- `POST /chat` recibe `{ sessionId?, message }` y devuelve `{ sessionId, text, audio }`.
  El **historial lo mantiene el servidor** por sesión: el cliente solo manda el mensaje
  nuevo y reenvía el `sessionId` que recibe (la primera vez se omite y el servidor lo crea).
  Se guardan los últimos 20 mensajes por sesión y caducan tras 30 min de inactividad.

### Flujo Git
1. **No se hace push directo a `main`.** Rama por tarea: `feat/<area>-<cosa>` o `fix/...`.
2. Commits con [Conventional Commits](https://www.conventionalcommits.org/) y descripción en español:
   `feat(llm): soporte para Grok`, `fix(tts): manejo de error 429`.
3. Abrir **Pull Request** hacia `main`. Al menos **1 revisión** antes de mergear.
4. Pasar revisión de código antes de mergear a `main`.

### Roadmap
1. **MVP** (esto): una pregunta → una respuesta hablada, con historial.
2. **Conversación**: afinar system prompt y personalidad de Helión.
3. **Pulido**: streaming del LLM, mejores estados de UI, manejo de errores y de costes.
