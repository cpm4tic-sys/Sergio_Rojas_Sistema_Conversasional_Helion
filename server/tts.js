// Text-to-Speech con ElevenLabs usando un voice_id fijo (la voz que reutilizamos).
// La API key y el voice_id viven en .env, nunca en el cliente.
const API_KEY = process.env.ELEVENLABS_API_KEY;
const VOICE_ID = process.env.ELEVENLABS_VOICE_ID;
const MODEL = process.env.ELEVENLABS_MODEL || 'eleven_multilingual_v2';

/**
 * Convierte texto en audio (mp3) con la voz configurada.
 * @param {string} text
 * @returns {Promise<Buffer>} Audio mp3.
 */
export async function synthesize(text) {
  if (!API_KEY) throw new Error('Falta ELEVENLABS_API_KEY en el entorno (.env).');
  if (!VOICE_ID) throw new Error('Falta ELEVENLABS_VOICE_ID en el entorno (.env).');

  const res = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${VOICE_ID}`,
    {
      method: 'POST',
      headers: {
        'xi-api-key': API_KEY,
        'Content-Type': 'application/json',
        Accept: 'audio/mpeg',
      },
      body: JSON.stringify({
        text,
        model_id: MODEL,
        voice_settings: { stability: 0.5, similarity_boost: 0.75 },
      }),
    }
  );

  if (!res.ok) {
    throw new Error(`TTS ${res.status}: ${await res.text()}`);
  }

  return Buffer.from(await res.arrayBuffer());
}
