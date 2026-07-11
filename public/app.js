// Frontend: captura voz con la Web Speech API (gratis, en el navegador),
// la manda a /chat, y reproduce el audio que devuelve el servidor.
// Nota: la Web Speech API funciona bien en Chrome/Edge; en Firefox/Safari puede fallar.

const micBtn = document.getElementById('mic');
const statusEl = document.getElementById('status');
const logEl = document.getElementById('log');

// Base del backend. Vacío = mismo origen (Express sirve el front). Si algún día
// se separan front y back, basta poner aquí la URL del backend.
const API_BASE = '';

// El historial lo mantiene el servidor por sesión. El cliente solo guarda el id
// de sesión que devuelve el backend y lo reenvía en cada turno.
let sessionId = null;

const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

if (!SpeechRecognition) {
  setStatus('Tu navegador no soporta reconocimiento de voz. Usa Chrome o Edge.');
  micBtn.disabled = true;
} else {
  // Al cargar, comprobamos que el backend esté listo (útil mientras faltan claves).
  checkBackend();
}

// Consulta GET /health y refleja el estado del backend en la UI.
async function checkBackend() {
  try {
    const res = await fetch(`${API_BASE}/health`);
    const health = await res.json();
    if (health.status === 'listo') {
      setStatus('Pulsa el botón para hablar');
    } else {
      setStatus(`Backend sin configurar (faltan: ${health.missing.join(', ')})`);
      micBtn.disabled = true;
    }
  } catch {
    setStatus('No se puede conectar con el backend.');
    micBtn.disabled = true;
  }
}

const recognition = SpeechRecognition ? new SpeechRecognition() : null;

if (recognition) {
  recognition.lang = 'es-ES';
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  recognition.onresult = (e) => {
    const text = e.results[0][0].transcript;
    addLine('Tú', text);
    sendToAssistant(text);
  };
  recognition.onerror = (e) => setStatus('Error de micro: ' + e.error);
  recognition.onend = () => micBtn.classList.remove('listening');
}

micBtn.addEventListener('click', () => {
  if (!recognition) return;
  setStatus('Escuchando…');
  micBtn.classList.add('listening');
  recognition.start();
});

async function sendToAssistant(text) {
  setStatus('Pensando…');
  micBtn.disabled = true;
  try {
    const res = await fetch(`${API_BASE}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId, message: text }),
    });
    if (!res.ok) {
      const { error } = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(error);
    }

    const { sessionId: id, text: reply, audio } = await res.json();
    sessionId = id; // el servidor lo crea en el primer turno; lo reusamos después.
    addLine('Helión', reply);

    setStatus('Hablando…');
    await playAudio(audio);
    setStatus('Pulsa el botón para hablar');
  } catch (err) {
    // El servidor solo guarda el turno si va bien, así que en error no hay nada
    // que deshacer en el cliente: basta con avisar.
    setStatus('Error: ' + err.message);
  } finally {
    micBtn.disabled = false;
  }
}

function playAudio(base64Mp3) {
  return new Promise((resolve) => {
    const audio = new Audio('data:audio/mpeg;base64,' + base64Mp3);
    audio.onended = resolve;
    audio.onerror = resolve;
    audio.play();
  });
}

function setStatus(msg) {
  statusEl.textContent = msg;
}

function addLine(who, text) {
  const p = document.createElement('p');
  const strong = document.createElement('strong');
  strong.textContent = who + ': ';
  p.appendChild(strong);
  p.appendChild(document.createTextNode(text));
  logEl.appendChild(p);
  logEl.scrollTop = logEl.scrollHeight;
}
