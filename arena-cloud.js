/**
 * Servidor Cloud ligero de Dexter Arena (para Render / Railway / Fly.io).
 * Sin sqlite3 ni dependencias pesadas: solo Express + WebSockets + Gemini API.
 */
const express = require('express');
const http = require('http');
const path = require('path');
const { ArenaManager } = require('./lib/arena/arenaServer');

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.set('trust proxy', 1);
app.use('/css', express.static(path.join(__dirname, 'css')));
app.use('/js', express.static(path.join(__dirname, 'js')));
app.use('/img', express.static(path.join(__dirname, 'img')));

// Healthcheck para Render/Railway
app.get('/health', (req, res) => res.json({ ok: true, service: 'dexter-arena' }));

// Raíz redirige directo a la pantalla TV / Juez
app.get('/', (req, res) => res.redirect('/arena'));

const httpServer = http.createServer(app);
const arenaManager = new ArenaManager({
  port: PORT,
  useOllama: false,
  useCloudAI: true
});
arenaManager.attachToServer(httpServer, app);

httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`\n🎮 [Dexter Arena Cloud] Activo en puerto ${PORT}`);
  console.log(`🤖 Juez IA (Gemini): ${arenaManager.judge.isCloudAIEnabled() ? 'ACTIVO' : 'Modo banco curado (falta GEMINI_API_KEY)'}`);
  console.log(`📺 Pantalla TV:  ${arenaManager.getJoinBaseUrl()}/arena`);
  console.log(`📱 Jugadores:    ${arenaManager.getJoinUrl()}`);
  console.log(`🖨️ QRs Cabeza:   ${arenaManager.getJoinBaseUrl()}/arena/qrs\n`);
});
