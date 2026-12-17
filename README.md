# 🎮 Dexter Arena — Multijugador en Vivo con Juez IA

Juego presencial multijugador en tiempo real controlado por **Dexter (Juez IA)**.

## Rutas
- `/arena` — Pantalla TV / Juez Dexter (marcador, QR de ingreso, voz y control de rondas)
- `/play` — Panel móvil de cada jugador (nombre + edad + controles/sensores dinámicos)
- `/arena/qrs` — Generador e impresora de códigos QR para cabeza (`ROJO 1..N` y `VERDE 1..N`)

## Variables de entorno (IA en la nube)
Configura al menos una de estas claves (opcional: si no hay clave o se agota la cuota, usa el banco curado en español):
- `GEMINI_API_KEY` (Google Gemini API)
- `GROQ_API_KEY` (Groq API gratuita, modelo `llama-3.3-70b-versatile`)
- `OPENAI_API_KEY` (OpenAI API)

## Despliegue en 1 clic en Render
[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/mwm1987/dexter-arena)
