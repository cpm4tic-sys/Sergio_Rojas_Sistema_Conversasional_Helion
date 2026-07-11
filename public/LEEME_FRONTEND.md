# public/ — parte visual (Helion)

## Qué hay aquí
- `index.html` — estructura + estilos (todo en un archivo, sin dependencias de build).
- `app.js` — toda la lógica: micrófono, llamada al servidor, reproducción de audio.

No hay `.env` ni claves de API en esta carpeta. Eso vive en `server/`, tal cual dice el README general.

## El contrato con el servidor (no cambiar sin avisar al equipo)

```
POST /chat
Body:      { "messages": [ { "role": "user" | "assistant", "content": "..." }, ... ] }
Respuesta: { "text": "...", "audio": "base64-mp3-o-null" }
```

- `app.js` manda el **historial completo** en cada turno (así el LLM tiene contexto).
- No se manda ningún mensaje `role: "system"` desde el cliente — la personalidad/system
  prompt de Helion es cosa de `server/llm.js`, no del frontend.
- Si `audio` viene vacío/null, el frontend simplemente no reproduce nada y vuelve a
  "Toca para hablar" — no rompe el flujo. Útil mientras tts.js no esté listo todavía:
  se puede probar solo el texto sin tener ElevenLabs conectado.

## Cómo probarlo ya, sin esperar al backend
Si tu compañero aún no tiene `POST /chat` funcionando, puedes montar un mock rápido
en 5 líneas (Express, JSON estático) que devuelva `{ text: "...", audio: null }`
para comprobar todo el flujo de voz → UI sin depender de nadie:

```js
// server/index.js (versión mínima de prueba)
app.use(express.json());
app.use(express.static('public'));
app.post('/chat', (req, res) => {
  res.json({ text: 'Esto es una respuesta de prueba.', audio: null });
});
app.listen(3000);
```

## Estados del asistente (clase CSS en `#orb-wrap`)
`idle` → `listening` → `thinking` → `speaking` → vuelta a `idle`.
Tocar el orbe mientras habla interrumpe el audio. Tocarlo mientras escucha, corta
la captura y descarta lo dicho (no manda nada a medias).

## Compatibilidad
La Web Speech API (reconocimiento de voz) solo va bien en **Chrome/Edge** (escritorio
y Android). En Firefox/Safari, `app.js` lo detecta y muestra un aviso en vez de
romperse silenciosamente.

## Móvil
- `100dvh` en vez de `100vh` para que la barra de Chrome en Android no recorte el layout.
- `env(safe-area-inset-*)` para el notch/home-indicator de iOS.
- Botón del orbe de 176px (bien por encima del mínimo táctil de 44–48px).
- `touch-action: manipulation` para que no haya delay de doble-tap-zoom al tocar.
