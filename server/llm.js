// Capa LLM aislada.
// Hoy: OpenAI (gpt-4o-mini). Mañana: para pasar a Grok (xAI) basta cambiar en .env
// LLM_BASE_URL, LLM_MODEL y la API key — xAI es compatible con el formato de OpenAI,
// así que este código no cambia.
const BASE_URL = process.env.LLM_BASE_URL || 'https://api.openai.com/v1';
const MODEL = process.env.LLM_MODEL || 'gpt-4o-mini';
const API_KEY = process.env.OPENAI_API_KEY;

// Personalidad del asistente. Respuestas breves porque se van a escuchar, no a leer,
// y porque ElevenLabs factura por caracteres.
const SYSTEM_PROMPT =
  'Eres Helión, un asistente de voz que habla en español. ' +
  'Responde de forma breve y natural, en 1-3 frases, como en una conversación hablada. ' +
  'Evita listas y markdown; habla como una persona.';

/**
 * @param {{role: 'user'|'assistant', content: string}[]} messages Historial de la conversación.
 * @returns {Promise<string>} Respuesta del asistente en texto.
 */
export async function askLLM(messages) {
  if (!API_KEY) throw new Error('Falta OPENAI_API_KEY en el entorno (.env).');

  const res = await fetch(`${BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${API_KEY}`,
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 200,
      messages: [{ role: 'system', content: SYSTEM_PROMPT }, ...messages],
    }),
  });

  if (!res.ok) {
    throw new Error(`LLM ${res.status}: ${await res.text()}`);
  }

  const data = await res.json();
  return data.choices[0].message.content.trim();
}
