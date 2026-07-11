// Servidor Express: sirve el frontend estático y expone POST /chat.
// Orquesta las dos llamadas de pago (LLM → TTS) manteniendo las API keys en el servidor.
import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { askLLM } from './llm.js';
import { synthesize } from './tts.js';
import { getSession, appendTurn } from './sessions.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Claves imprescindibles para responder a /chat (el LLM y la voz se usan en cada turno).
// TAVILY_API_KEY es opcional: sin ella el asistente funciona, pero sin acceso a internet.
const CORE_KEYS = ['OPENAI_API_KEY', 'ELEVENLABS_API_KEY', 'ELEVENLABS_VOICE_ID'];

const missingCore = () => CORE_KEYS.filter((k) => !process.env[k]);

const app = express();
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, '..', 'public')));

// GET /health — estado de configuración. Útil para saber, sin arrancar el flujo,
// qué claves están puestas y si el backend está listo para conversar.
app.get('/health', (_req, res) => {
  const missing = missingCore();
  res.json({
    status: missing.length === 0 ? 'listo' : 'faltan_claves',
    config: {
      llm: !!process.env.OPENAI_API_KEY,
      elevenlabs: !!(process.env.ELEVENLABS_API_KEY && process.env.ELEVENLABS_VOICE_ID),
      internet: !!process.env.TAVILY_API_KEY, // opcional
    },
    missing,
  });
});

// POST /chat
//   body: { sessionId?: string, message: string }
//   res:  { sessionId: string, text: string, audio: string (mp3 en base64) }
// El historial lo mantiene el servidor por sesión (ver sessions.js), así el cliente
// solo manda el mensaje nuevo. La primera vez se omite sessionId y el servidor lo crea.
app.post('/chat', async (req, res) => {
  const missing = missingCore();
  if (missing.length > 0) {
    return res.status(503).json({
      error: `Backend sin configurar. Faltan en .env: ${missing.join(', ')}`,
    });
  }

  try {
    const { sessionId, message } = req.body;
    if (typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ error: 'Falta "message" (texto no vacío).' });
    }

    const session = getSession(sessionId);
    const userMsg = { role: 'user', content: message };
    // Historial guardado + el mensaje nuevo (sin persistirlo aún, por si falla la llamada).
    const messages = [...session.messages, userMsg];

    const text = await askLLM(messages);        // texto → respuesta
    const audio = await synthesize(text);       // respuesta → audio con tu voz

    // Solo persistimos el turno si LLM y TTS fueron bien.
    appendTurn(session.id, userMsg, { role: 'assistant', content: text });

    res.json({ sessionId: session.id, text, audio: audio.toString('base64') });
  } catch (err) {
    console.error('[/chat]', err);
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Helión escuchando en http://localhost:${PORT}`);

  const missing = missingCore();
  if (missing.length === 0) {
    console.log('✅ Configuración completa: listo para conversar.');
  } else {
    console.warn(`⚠️  Faltan claves en .env: ${missing.join(', ')} — /chat responderá 503 hasta rellenarlas.`);
  }
  if (!process.env.TAVILY_API_KEY) {
    console.warn('ℹ️  Sin TAVILY_API_KEY: el asistente funcionará sin acceso a internet.');
  }
});
