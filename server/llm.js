// Capa LLM aislada, con function calling para dar acceso a internet.
// Hoy: OpenAI (gpt-4o-mini). Mañana: para pasar a Grok (xAI) basta cambiar en .env
// LLM_BASE_URL, LLM_MODEL y la API key — xAI es compatible con el formato de OpenAI
// (incluidas las "tools"), así que este código no cambia.
import { webSearch } from './tools/search.js';

const BASE_URL = process.env.LLM_BASE_URL || 'https://api.openai.com/v1';
const MODEL = process.env.LLM_MODEL || 'gpt-4o-mini';
const API_KEY = process.env.OPENAI_API_KEY;

// Personalidad del asistente. Respuestas breves porque se van a escuchar, no a leer,
// y porque ElevenLabs factura por caracteres.
const SYSTEM_PROMPT =
  'Eres Helión, un asistente de voz que habla en español. ' +
  'Responde de forma breve y natural, en 1-3 frases, como en una conversación hablada. ' +
  'Evita listas y markdown, y no leas URLs en voz alta. ' +
  'Tienes una herramienta de búsqueda web (web_search): úsala cuando necesites ' +
  'información actual, noticias o datos que puedan haber cambiado, y luego resume lo encontrado.';

// Herramientas expuestas al modelo (formato OpenAI, compatible también con Grok).
const TOOLS = [
  {
    type: 'function',
    function: {
      name: 'web_search',
      description:
        'Busca información actual en internet. Úsalo para datos recientes, noticias, ' +
        'precios, hechos que puedan haber cambiado o cualquier cosa que no sepas con certeza.',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'La consulta de búsqueda, en el idioma más relevante para la fuente.',
          },
        },
        required: ['query'],
      },
    },
  },
];

const MAX_TOOL_ROUNDS = 3; // Cortafuegos: evita bucles infinitos de herramientas.

/**
 * @param {{role: 'user'|'assistant', content: string}[]} messages Historial de la conversación.
 * @returns {Promise<string>} Respuesta del asistente en texto.
 */
export async function askLLM(messages) {
  if (!API_KEY) throw new Error('Falta OPENAI_API_KEY en el entorno (.env).');

  const convo = [{ role: 'system', content: SYSTEM_PROMPT }, ...messages];

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const msg = await callLLM(convo);

    // Sin llamadas a herramientas → es la respuesta final.
    if (!msg.tool_calls?.length) return msg.content.trim();

    // El modelo pide usar herramientas: registramos su turno y ejecutamos cada llamada.
    convo.push(msg);
    for (const call of msg.tool_calls) {
      convo.push({
        role: 'tool',
        tool_call_id: call.id,
        content: await runTool(call),
      });
    }
  }

  // Rondas agotadas: forzamos una respuesta final sin más herramientas.
  const finalMsg = await callLLM(convo, 'none');
  return finalMsg.content.trim();
}

/** Una llamada al endpoint de chat completions. */
async function callLLM(messages, toolChoice = 'auto') {
  // Solo ofrecemos la búsqueda web si hay clave de Tavily. Si no, el asistente
  // sigue funcionando como chat normal (sin internet) en vez de fallar.
  const useTools = !!process.env.TAVILY_API_KEY;

  const res = await fetch(`${BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${API_KEY}`,
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 300,
      messages,
      ...(useTools ? { tools: TOOLS, tool_choice: toolChoice } : {}),
    }),
  });

  if (!res.ok) {
    throw new Error(`LLM ${res.status}: ${await res.text()}`);
  }

  const data = await res.json();
  return data.choices[0].message;
}

/** Ejecuta una tool_call y devuelve su resultado como string (JSON). */
async function runTool(call) {
  try {
    if (call.function.name === 'web_search') {
      const { query } = JSON.parse(call.function.arguments);
      return JSON.stringify(await webSearch(query));
    }
    return JSON.stringify({ error: `Herramienta desconocida: ${call.function.name}` });
  } catch (err) {
    // Devolvemos el error al modelo para que reaccione, en vez de romper la conversación.
    return JSON.stringify({ error: err.message });
  }
}
