// Búsqueda web con Tavily. Devuelve resultados ya rankeados y resumidos,
// listos para inyectar en el contexto del LLM.
const API_KEY = process.env.TAVILY_API_KEY;

/**
 * @param {string} query Consulta de búsqueda.
 * @param {{ maxResults?: number }} [opts]
 * @returns {Promise<{ answer: string|null, sources: {title: string, url: string, content: string}[] }>}
 */
export async function webSearch(query, { maxResults = 5 } = {}) {
  if (!API_KEY) throw new Error('Falta TAVILY_API_KEY en el entorno (.env).');

  const res = await fetch('https://api.tavily.com/search', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${API_KEY}`,
    },
    body: JSON.stringify({
      query,
      search_depth: 'basic',
      max_results: maxResults,
      include_answer: true, // Tavily ya devuelve un resumen generado por LLM.
      topic: 'general',
    }),
  });

  if (!res.ok) {
    throw new Error(`Tavily ${res.status}: ${await res.text()}`);
  }

  const data = await res.json();
  return {
    answer: data.answer ?? null,
    sources: (data.results || []).map((r) => ({
      title: r.title,
      url: r.url,
      content: r.content,
    })),
  };
}
