/**
 * dev-mock-server.js
 * -----------------------------------------------------------------------
 * SOLO PARA PRUEBAS LOCALES. No es parte del backend real (eso lo hace
 * el compañero en server/). Esto simula { text, audio } para poder
 * probar todo el flujo de voz/texto sin depender de que server/ ya
 * esté terminado.
 *
 * Uso:
 *   1) npm install express   (si no lo tienes ya instalado en el repo)
 *   2) node dev-mock-server.js
 *   3) abre http://localhost:3000
 *
 * NO subir este archivo a la rama de main / no mezclarlo con server/.
 * -----------------------------------------------------------------------
 */
const express = require('express');
const path = require('path');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.post('/chat', (req, res) => {
  const messages = req.body?.messages || [];
  const lastUserMessage = messages[messages.length - 1]?.content || '';

  // Eco simple, solo para ver el flujo completo funcionando.
  res.json({
    text: `Recibido: "${lastUserMessage}". (Esto es una respuesta de prueba, sin LLM real todavía.)`,
    audio: null, // sin ElevenLabs conectado, el frontend simplemente no reproduce nada
  });
});

app.listen(3000, () => {
  console.log('Mock server de pruebas en http://localhost:3000');
});
