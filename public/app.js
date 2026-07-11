// Frontend: captura voz con la Web Speech API (gratis, en el navegador),
// la manda a /chat, y reproduce el audio que devuelve el servidor.
// Nota: la Web Speech API funciona bien en Chrome/Edge; en Firefox/Safari puede fallar.

const micBtn = document.getElementById('mic');
const statusEl = document.getElementById('status');
const logEl = document.getElementById('log');

// Historial de la conversación que se envía al servidor para dar contexto al LLM.
const history = [];

const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

if (!SpeechRecognition) {
  setStatus('Tu navegador no soporta reconocimiento de voz. Usa Chrome o Edge.');
  micBtn.disabled = true;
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
  history.push({ role: 'user', content: text });
  setStatus('Pensando…');
  micBtn.disabled = true;
  try {
    const res = await fetch('/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: history }),
    });
    if (!res.ok) {
      const { error } = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(error);
    }

    const { text: reply, audio } = await res.json();
    history.push({ role: 'assistant', content: reply });
    addLine('Helión', reply);

    setStatus('Hablando…');
    await playAudio(audio);
    setStatus('Pulsa el botón para hablar');
  } catch (err) {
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
