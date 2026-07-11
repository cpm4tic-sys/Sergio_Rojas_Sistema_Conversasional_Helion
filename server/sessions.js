// Historial de conversación en memoria, por sesión.
// Acota coste y contexto de dos formas:
//   - se guardan solo los últimos MAX_MESSAGES mensajes (ventana deslizante),
//   - las sesiones inactivas caducan (SESSION_TTL_MS) para no acumular memoria.
// Es memoria del proceso: si el servidor se reinicia, se pierde (suficiente para el MVP).
import { randomUUID } from 'crypto';

export const MAX_MESSAGES = 20; // 10 turnos (user + assistant)
const SESSION_TTL_MS = 30 * 60 * 1000; // 30 min de inactividad

const sessions = new Map(); // id -> { messages: [], lastAccess: number }

/**
 * Devuelve la sesión indicada (creándola si no existe o el id no es válido).
 * @param {string|undefined} id
 * @returns {{ id: string, messages: {role: string, content: string}[] }}
 */
export function getSession(id) {
  pruneExpired();

  if (id && sessions.has(id)) {
    const s = sessions.get(id);
    s.lastAccess = Date.now();
    return { id, messages: s.messages };
  }

  const newId = randomUUID();
  sessions.set(newId, { messages: [], lastAccess: Date.now() });
  return { id: newId, messages: sessions.get(newId).messages };
}

/**
 * Añade un turno (mensaje de usuario + respuesta) y recorta a la ventana.
 */
export function appendTurn(id, userMsg, assistantMsg) {
  const s = sessions.get(id);
  if (!s) return;

  s.messages.push(userMsg, assistantMsg);
  if (s.messages.length > MAX_MESSAGES) {
    s.messages.splice(0, s.messages.length - MAX_MESSAGES);
  }
  s.lastAccess = Date.now();
}

/** Elimina las sesiones que llevan más de SESSION_TTL_MS sin usarse. */
function pruneExpired() {
  const now = Date.now();
  for (const [id, s] of sessions) {
    if (now - s.lastAccess > SESSION_TTL_MS) sessions.delete(id);
  }
}
