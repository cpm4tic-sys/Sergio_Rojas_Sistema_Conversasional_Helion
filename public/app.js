/**
 * Helion · frontend (public/app.js)
 * -----------------------------------------------------------------------
 * Responsabilidad de este archivo: TODO lo que pasa en el navegador.
 *   1) Capturar voz con la Web Speech API (STT nativo del navegador).
 *   2) Mandar el historial de mensajes al servidor con POST /chat.
 *   3) Reproducir el audio (TTS) que devuelve el servidor.
 *
 * Contrato con el backend (lo implementa el compañero de "server/"):
 *   POST /chat
 *     body     -> { messages: [{ role: 'user'|'assistant', content: string }, ...] }
 *     response -> { text: string, audio: string }  // audio = mp3 en base64
 *
 * Este archivo NO sabe nada de OpenAI/Grok/ElevenLabs/Tavily ni de API keys:
 * eso vive en server/. Aquí solo se habla el idioma { messages } / { text, audio }.
 * Mientras esa forma no cambie, el backend puede reescribirse entero sin
 * tocar una sola línea de este archivo.
 * -----------------------------------------------------------------------
 */

(() => {
  'use strict';

  // ---------------------------------------------------------------------
  // Configuración
  // ---------------------------------------------------------------------
  // Ruta relativa al propio origen: funciona igual en localhost:3000,
  // en un dominio propio, o detrás de un proxy/túnel, sin tocar nada.
  const CHAT_ENDPOINT = new URL('/chat', window.location.origin).toString();
  const RECOGNITION_LANG = 'es-ES';

  // ---------------------------------------------------------------------
  // Referencias al DOM
  // ---------------------------------------------------------------------
  const orbWrap = document.getElementById('orb-wrap');
  const orb = document.getElementById('orb');
  const statusLabel = document.getElementById('status-label');
  const partialLabel = document.getElementById('partial');
  const transcriptList = document.getElementById('transcript');
  const banner = document.getElementById('banner');
  const audioPlayer = document.getElementById('audio-player');
  const textForm = document.getElementById('text-form');
  const textInput = document.getElementById('text-input');

  // ---------------------------------------------------------------------
  // Estado de la conversación
  // ---------------------------------------------------------------------
  // Historial que se envía en cada petición. Solo user/assistant:
  // el "system prompt" / personalidad de Helion vive en el servidor (llm.js).
  const messages = [];

  const STATUS = {
    IDLE: 'idle',
    LISTENING: 'listening',
    THINKING: 'thinking',
    SPEAKING: 'speaking',
    ERROR: 'error',
  };

  const STATUS_LABELS = {
    [STATUS.IDLE]: 'Toca para hablar',
    [STATUS.LISTENING]: 'Escuchando…',
    [STATUS.THINKING]: 'Pensando…',
    [STATUS.SPEAKING]: 'Hablando…',
    [STATUS.ERROR]: 'Algo ha ido mal · toca para reintentar',
  };

  let currentStatus = STATUS.IDLE;

  function setStatus(next) {
    currentStatus = next;
    orbWrap.classList.remove(STATUS.LISTENING, STATUS.THINKING, STATUS.SPEAKING, STATUS.ERROR);
    if (next !== STATUS.IDLE) orbWrap.classList.add(next);
    orb.setAttribute('aria-pressed', String(next === STATUS.LISTENING));
    statusLabel.textContent = STATUS_LABELS[next] || '';
    if (next !== STATUS.LISTENING) partialLabel.textContent = '';
  }

  function showBanner(msg) {
    banner.textContent = msg;
    banner.classList.add('visible');
  }

  function hideBanner() {
    banner.classList.remove('visible');
    banner.textContent = '';
  }

  // ---------------------------------------------------------------------
  // Registro (transcript) en pantalla
  // ---------------------------------------------------------------------
  function addBubble(role, text) {
    const li = document.createElement('li');
    li.className = role; // 'user' | 'assistant' | 'system'
    li.textContent = text;
    transcriptList.appendChild(li);
    transcriptList.scrollTop = transcriptList.scrollHeight;
    return li;
  }

  // ---------------------------------------------------------------------
  // Reconocimiento de voz (STT)
  // ---------------------------------------------------------------------
  const SpeechRecognitionImpl = window.SpeechRecognition || window.webkitSpeechRecognition;
  let recognition = null;
  let recognitionActive = false;

  function initRecognition() {
    if (!SpeechRecognitionImpl) {
      showBanner(
        'Este navegador no soporta reconocimiento de voz (Web Speech API). ' +
        'Usa Chrome o Edge en escritorio, o Chrome en Android.'
      );
      orb.disabled = true;
      setStatus(STATUS.ERROR);
      return;
    }

    recognition = new SpeechRecognitionImpl();
    recognition.lang = RECOGNITION_LANG;
    recognition.continuous = false;
    recognition.interimResults = true;

    recognition.onresult = handleSpeechResult;
    recognition.onerror = handleSpeechError;
    recognition.onend = () => {
      recognitionActive = false;
      if (currentStatus === STATUS.LISTENING) setStatus(STATUS.IDLE);
    };
  }

  function handleSpeechResult(event) {
    let interim = '';
    let final = '';

    for (let i = event.resultIndex; i < event.results.length; i++) {
      const result = event.results[i];
      if (result.isFinal) {
        final += result[0].transcript;
      } else {
        interim += result[0].transcript;
      }
    }

    if (interim) partialLabel.textContent = interim;

    if (final.trim()) {
      partialLabel.textContent = '';
      recognition.stop();
      sendUserMessage(final.trim());
    }
  }

  function handleSpeechError(event) {
    recognitionActive = false;
    // 'no-speech' / 'aborted' son ruido normal (el usuario cortó o no dijo nada).
    if (event.error === 'no-speech' || event.error === 'aborted') {
      setStatus(STATUS.IDLE);
      return;
    }
    if (event.error === 'not-allowed' || event.error === 'permission-denied') {
      showBanner('Necesito permiso para usar el micrófono. Revisa los permisos del sitio.');
    } else {
      showBanner('No se pudo escuchar el micrófono (' + event.error + ').');
    }
    setStatus(STATUS.ERROR);
  }

  function startListening() {
    if (!recognition || recognitionActive) return;
    hideBanner();
    try {
      recognition.start();
      recognitionActive = true;
      setStatus(STATUS.LISTENING);
    } catch (err) {
      showBanner('No se pudo iniciar el micrófono. Inténtalo de nuevo.');
      setStatus(STATUS.ERROR);
    }
  }

  function stopListening() {
    if (recognition && recognitionActive) recognition.stop();
  }

  // ---------------------------------------------------------------------
  // Conversación con el servidor
  // ---------------------------------------------------------------------
  async function sendUserMessage(text) {
    addBubble('user', text);
    messages.push({ role: 'user', content: text });
    setStatus(STATUS.THINKING);

    try {
      const response = await fetch(CHAT_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages }),
      });

      if (!response.ok) {
        throw new Error(`El servidor respondió ${response.status}`);
      }

      const data = await response.json();
      // Se espera exactamente: { text: string, audio: string(base64 mp3) }
      const replyText = data && typeof data.text === 'string' ? data.text : null;
      const replyAudio = data && typeof data.audio === 'string' ? data.audio : null;

      if (!replyText) throw new Error('Respuesta del servidor sin "text".');

      messages.push({ role: 'assistant', content: replyText });
      addBubble('assistant', replyText);

      if (replyAudio) {
        playAudio(replyAudio);
      } else {
        // El backend puede no devolver audio (p.ej. si TTS falla) sin romper el flujo.
        setStatus(STATUS.IDLE);
      }
    } catch (err) {
      // TypeError = fetch ni siquiera pudo conectar (servidor apagado, CORS, sin red).
      // Cualquier otro error viene de una respuesta que sí llegó pero no era válida.
      const serverUnreachable = err instanceof TypeError;
      const message = serverUnreachable
        ? 'No hay servidor escuchando en /chat todavía. Arranca "server/" (o el mock de pruebas) y vuelve a intentarlo.'
        : (err.message || 'Error al hablar con el servidor.');

      addBubble('system', message);
      showBanner(message);
      setStatus(STATUS.ERROR);
    }
  }

  // ---------------------------------------------------------------------
  // Reproducción de audio (TTS)
  // ---------------------------------------------------------------------
  function playAudio(base64Mp3) {
    audioPlayer.src = `data:audio/mpeg;base64,${base64Mp3}`;
    setStatus(STATUS.SPEAKING);

    audioPlayer.play().catch(() => {
      // Reproducción bloqueada por el navegador (autoplay policy). No es un
      // fallo real: el usuario ya interactuó (pulsó el orbe), así que en la
      // práctica esto casi nunca salta, pero lo cubrimos igualmente.
      showBanner('Toca el orbe para escuchar la respuesta.');
      setStatus(STATUS.IDLE);
    });
  }

  audioPlayer.addEventListener('ended', () => {
    if (currentStatus === STATUS.SPEAKING) setStatus(STATUS.IDLE);
  });

  function stopSpeaking() {
    audioPlayer.pause();
    audioPlayer.currentTime = 0;
  }

  // ---------------------------------------------------------------------
  // Interacción principal: un único botón para todo
  // ---------------------------------------------------------------------
  orb.addEventListener('click', () => {
    switch (currentStatus) {
      case STATUS.IDLE:
      case STATUS.ERROR:
        hideBanner();
        startListening();
        break;
      case STATUS.LISTENING:
        stopListening();
        break;
      case STATUS.SPEAKING:
        // Tocar mientras habla interrumpe la respuesta, como cortar a alguien.
        stopSpeaking();
        setStatus(STATUS.IDLE);
        break;
      case STATUS.THINKING:
        // Ya hay una petición en curso; no hacemos nada hasta que resuelva.
        break;
      default:
        break;
    }
  });

  // ---------------------------------------------------------------------
  // Entrada por texto (alternativa a la voz: pruebas, o navegadores sin STT)
  // ---------------------------------------------------------------------
  textForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const text = textInput.value.trim();
    if (!text || currentStatus === STATUS.THINKING) return;

    // Si estaba escuchando por voz, la escritura manual tiene prioridad.
    if (recognitionActive) stopListening();

    textInput.value = '';
    sendUserMessage(text);
  });

  // ---------------------------------------------------------------------
  // Arranque
  // ---------------------------------------------------------------------
  initRecognition();
  setStatus(STATUS.IDLE);
})();
