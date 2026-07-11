// Servidor Express: sirve el frontend estático y expone POST /chat.
// Orquesta las dos llamadas de pago (LLM → TTS) manteniendo las API keys en el servidor.
import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { askLLM } from './llm.js';
import { synthesize } from './tts.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, '..', 'public')));

// POST /chat
//   body: { messages: [{ role: 'user'|'assistant', content: string }, ...] }
//   res:  { text: string, audio: string (mp3 en base64) }
app.post('/chat', async (req, res) => {
  try {
    const { messages } = req.body;
    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: 'Falta "messages" (array no vacío).' });
    }

    const text = await askLLM(messages);        // texto → respuesta
    const audio = await synthesize(text);       // respuesta → audio con tu voz

    res.json({ text, audio: audio.toString('base64') });
  } catch (err) {
    console.error('[/chat]', err);
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Helión escuchando en http://localhost:${PORT}`);
});
