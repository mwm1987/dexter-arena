const path = require('path');
const crypto = require('crypto');
const { WebSocketServer, WebSocket } = require('ws');
const QRCode = require('qrcode');
let MsEdgeTTS = null;
let OUTPUT_FORMAT = null;
try {
  ({ MsEdgeTTS, OUTPUT_FORMAT } = require('msedge-tts'));
} catch (_) {}
const { AIJudge, GAME_CATALOG } = require('./aiJudge');

const ALLOWED_SPANISH_VOICES = new Set([
  'es-AR-TomasNeural',
  'es-AR-ElenaNeural',
  'es-ES-AlvaroNeural',
  'es-ES-ElviraNeural',
  'es-MX-JorgeNeural',
  'es-CO-GonzaloNeural'
]);
const { createGameEngine } = require('./games');
const { getLocalIPv4, getAgeGroup } = require('./networkHelper');

class ArenaManager {
  constructor(options = {}) {
    this.port = options.port || 3000;
    this.localIp = getLocalIPv4();
    this.publicUrl = options.publicUrl || process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || '';
    this.judge = new AIJudge({ useOllama: options.useOllama !== false, useCloudAI: options.useCloudAI !== false });

    this.tvClients = new Set();
    this.playerSockets = new Map(); // playerId -> ws

    this.resetRoom();
  }

  resetRoom(keepPlayers = false) {
    if (this.activeEngine) {
      this.activeEngine.cleanup();
      this.activeEngine = null;
    }
    if (this.introTimer) {
      clearTimeout(this.introTimer);
      this.introTimer = null;
    }

    this.judge.reset();
    this.phase = 'LOBBY';
    this.config = {
      totalRounds: 8,
      enabledGameIds: GAME_CATALOG.map(g => g.id)
    };
    this.scores = { ROJO: 0, VERDE: 0 };
    this.roundNumber = 0;
    this.isTieBreaker = false;
    this.currentGameMeta = null;
    this.currentDuelists = null;
    this.lastAnnouncement = '¡Bienvenidos a Dexter Arena! Escaneen el código QR para unirse.';
    this.lastResult = null;
    this.introEndsAt = null;

    if (!keepPlayers) {
      this.players = [];
    } else {
      for (const p of this.players) {
        p.team = null;
        p.qrLabel = null;
        p.qrCode = null;
        p.wins = 0;
      }
    }
  }

  getJoinBaseUrl() {
    if (this.publicUrl && /^https?:\/\//i.test(this.publicUrl.trim())) {
      return this.publicUrl.trim().replace(/\/+$/, '');
    }
    return `http://${this.localIp}:${this.port}`;
  }

  getJoinUrl() {
    return `${this.getJoinBaseUrl()}/play`;
  }

  addOrReconnectPlayer({ name, age, token }, ws) {
    // 1. Intentar reconexión por token
    if (token) {
      const existing = this.players.find(p => p.token === token);
      if (existing) {
        existing.connected = true;
        if (name && this.phase === 'LOBBY') existing.name = String(name).trim().slice(0, 20);
        if (age && this.phase === 'LOBBY') {
          existing.age = Math.max(4, Math.min(99, Number(age) || 20));
          existing.ageGroup = getAgeGroup(existing.age);
        }
        if (ws) this.playerSockets.set(existing.id, ws);
        this.broadcastAll();
        return existing;
      }
    }

    // 2. Nuevo jugador (solo permitido en LOBBY)
    if (this.phase !== 'LOBBY') {
      return { error: 'La partida ya comenzó. Espera a la siguiente partida.' };
    }

    const cleanName = String(name || '').trim().slice(0, 20);
    if (!cleanName) {
      return { error: 'Por favor ingresa tu nombre.' };
    }

    const parsedAge = Math.max(4, Math.min(99, Number(age) || 20));
    const player = {
      id: `p_${crypto.randomBytes(4).toString('hex')}`,
      token: crypto.randomBytes(12).toString('hex'),
      name: cleanName,
      age: parsedAge,
      ageGroup: getAgeGroup(parsedAge),
      team: null,
      qrLabel: null,
      qrCode: null,
      wins: 0,
      connected: true
    };
    this.players.push(player);
    if (ws) this.playerSockets.set(player.id, ws);
    this.broadcastAll();
    return player;
  }

  removePlayer(playerId) {
    if (this.phase !== 'LOBBY') return;
    this.players = this.players.filter(p => p.id !== playerId);
    const ws = this.playerSockets.get(playerId);
    if (ws) {
      try { ws.close(); } catch (_) {}
      this.playerSockets.delete(playerId);
    }
    this.broadcastAll();
  }

  divideTeams() {
    if (this.players.length < 2 || this.players.length % 2 !== 0) {
      return { error: 'Se necesita una cantidad PAR de jugadores (mínimo 2) para dividir equipos.' };
    }
    const shuffled = [...this.players].sort(() => Math.random() - 0.5);
    let redIdx = 1;
    let greenIdx = 1;
    shuffled.forEach((p, idx) => {
      if (idx % 2 === 0) {
        p.team = 'ROJO';
        p.qrLabel = `ROJO ${redIdx}`;
        p.qrCode = `DEXTER:ROJO:${redIdx}`;
        redIdx += 1;
      } else {
        p.team = 'VERDE';
        p.qrLabel = `VERDE ${greenIdx}`;
        p.qrCode = `DEXTER:VERDE:${greenIdx}`;
        greenIdx += 1;
      }
    });

    this.phase = 'TEAM_ASSIGNMENT';
    this.lastAnnouncement = this.judge.buildJudgeAnnouncement('teams');
    this.broadcastAll();
    // Precargar preguntas/acertijos frescos con Gemini API en segundo plano mientras se ponen los QRs
    this.judge.prefetchWithAI(this.players).catch(() => {});
    return { ok: true };
  }

  startNextRound(forcedGameId = null) {
    if (this.phase !== 'TEAM_ASSIGNMENT' && this.phase !== 'ROUND_RESULT') return;
    if (this.activeEngine) {
      this.activeEngine.cleanup();
      this.activeEngine = null;
    }

    // Verificar fin de partida si ya se completaron las rondas configuradas
    if (!this.isTieBreaker && this.config.totalRounds > 0 && this.roundNumber >= this.config.totalRounds) {
      if (this.scores.ROJO !== this.scores.VERDE) {
        this.phase = 'GAME_OVER';
        const championTeam = this.scores.ROJO > this.scores.VERDE ? 'ROJO' : 'VERDE';
        this.lastAnnouncement = this.judge.buildJudgeAnnouncement('game-over', { championTeam });
        this.broadcastAll();
        return;
      }
      // Empate: muerte súbita
      this.isTieBreaker = true;
      this.lastAnnouncement = this.judge.buildJudgeAnnouncement('tiebreaker');
    }

    this.roundNumber += 1;
    const gameMeta = forcedGameId
      ? (this.judge.getGameById(forcedGameId) || this.judge.pickNextGame({ playerCount: this.players.length, roundNumber: this.roundNumber, enabledGameIds: this.config.enabledGameIds }))
      : this.isTieBreaker
        ? this.judge.getGameById(Math.random() < 0.5 ? 'buzzer-trivia' : 'red-light')
        : this.judge.pickNextGame({
            playerCount: this.players.length,
            roundNumber: this.roundNumber,
            enabledGameIds: this.config.enabledGameIds
          });

    this.currentGameMeta = gameMeta;
    this.currentDuelists = gameMeta.mode === '1v1' ? this.judge.pickFairPair(this.players) : null;
    this.lastResult = null;
    this.phase = 'ROUND_INTRO';
    this.introEndsAt = Date.now() + 4000;

    if (gameMeta.mode === '1v1' && this.currentDuelists) {
      this.lastAnnouncement = this.judge.buildJudgeAnnouncement('round-1v1', {
        round: this.roundNumber,
        redName: this.currentDuelists.red?.name,
        greenName: this.currentDuelists.green?.name,
        gameName: gameMeta.name
      });
    } else {
      this.lastAnnouncement = this.judge.buildJudgeAnnouncement('round-group', {
        round: this.roundNumber,
        gameName: gameMeta.name
      });
    }

    this.judge.prefetchWithAI(this.players).catch(() => {});
    this.broadcastAll();

    if (this.judge.isCloudAIEnabled() && this.judge.brain) {
      const baseText = this.lastAnnouncement;
      const expectedRound = this.roundNumber;
      this.judge.brain.narrateEvent(baseText).then((funLine) => {
        if (funLine && this.roundNumber === expectedRound && (this.phase === 'ROUND_INTRO' || this.phase === 'ROUND_ACTIVE')) {
          this.lastAnnouncement = funLine;
          this.broadcastAll();
        }
      }).catch(() => {});
    }

    if (this.introTimer) clearTimeout(this.introTimer);
    this.introTimer = setTimeout(() => {
      this.introTimer = null;
      this.launchActiveGame();
    }, 4000);
  }

  launchActiveGame() {
    if (this.phase !== 'ROUND_INTRO' || !this.currentGameMeta) return;
    this.phase = 'ROUND_ACTIVE';
    this.activeEngine = createGameEngine(this.currentGameMeta.id, {
      judge: this.judge,
      players: this.players,
      duelists: this.currentDuelists,
      onUpdate: () => this.broadcastAll(),
      onFinish: (result) => this.handleRoundFinish(result)
    });
    this.activeEngine.start();
    this.broadcastAll();
  }

  handleRoundFinish(result) {
    if (this.activeEngine) {
      this.activeEngine.cleanup();
      this.activeEngine = null;
    }

    this.scores.ROJO += result.points?.ROJO || 0;
    this.scores.VERDE += result.points?.VERDE || 0;
    if (result.winnerPlayerId) {
      const winner = this.players.find(p => p.id === result.winnerPlayerId);
      if (winner) winner.wins = (winner.wins || 0) + 1;
    }

    this.lastResult = result;
    this.phase = 'ROUND_RESULT';

    if (result.winnerTeam === 'ROJO' || result.winnerTeam === 'VERDE') {
      this.lastAnnouncement = this.judge.buildJudgeAnnouncement('result-win', {
        winnerTeam: result.winnerTeam,
        reason: result.reason
      });
    } else {
      this.lastAnnouncement = this.judge.buildJudgeAnnouncement('result-tie', { reason: result.reason });
    }

    // Si era muerte súbita y ya se desempató, pasar a GAME_OVER en el siguiente avance
    if (this.isTieBreaker && this.scores.ROJO !== this.scores.VERDE) {
      this.config.totalRounds = this.roundNumber;
    }

    this.broadcastAll();
  }

  skipCurrentRound() {
    if (this.introTimer) {
      clearTimeout(this.introTimer);
      this.introTimer = null;
    }
    if (this.activeEngine) {
      this.activeEngine.cleanup();
      this.activeEngine = null;
    }
    this.lastResult = { winnerTeam: 'EMPATE', reason: 'Ronda saltada por el Juez.' };
    this.phase = 'ROUND_RESULT';
    this.lastAnnouncement = 'Ronda saltada. Pasemos al siguiente desafío.';
    this.broadcastAll();
  }

  handlePlayerAction(playerId, action) {
    if (this.phase === 'ROUND_ACTIVE' && this.activeEngine) {
      this.activeEngine.handleAction(playerId, action);
    }
  }

  getTvState() {
    const publicPlayers = this.players.map(p => ({
      id: p.id,
      name: p.name,
      age: p.age,
      ageGroup: p.ageGroup,
      team: p.team,
      qrLabel: p.qrLabel,
      qrCode: p.qrCode,
      wins: p.wins,
      connected: p.connected
    }));

    return {
      type: 'tv_state',
      phase: this.phase,
      aiEnabled: this.judge.isCloudAIEnabled(),
      joinUrl: this.getJoinUrl(),
      publicUrl: this.publicUrl,
      localIp: this.localIp,
      port: this.port,
      config: this.config,
      catalog: GAME_CATALOG,
      players: publicPlayers,
      canDivide: this.players.length >= 2 && this.players.length % 2 === 0,
      scores: this.scores,
      roundNumber: this.roundNumber,
      isTieBreaker: this.isTieBreaker,
      currentGame: this.currentGameMeta,
      duelists: this.currentDuelists ? {
        red: this.currentDuelists.red ? { id: this.currentDuelists.red.id, name: this.currentDuelists.red.name, qrLabel: this.currentDuelists.red.qrLabel, ageGroup: this.currentDuelists.red.ageGroup } : null,
        green: this.currentDuelists.green ? { id: this.currentDuelists.green.id, name: this.currentDuelists.green.name, qrLabel: this.currentDuelists.green.qrLabel, ageGroup: this.currentDuelists.green.ageGroup } : null
      } : null,
      introEndsAt: this.introEndsAt,
      gameState: this.activeEngine ? this.activeEngine.getPublicState() : null,
      lastResult: this.lastResult,
      announcement: this.lastAnnouncement
    };
  }

  getPlayerPayload(player) {
    return {
      type: 'player_state',
      phase: this.phase,
      me: {
        id: player.id,
        token: player.token,
        name: player.name,
        age: player.age,
        ageGroup: player.ageGroup,
        team: player.team,
        qrLabel: player.qrLabel,
        qrCode: player.qrCode
      },
      scores: this.scores,
      roundNumber: this.roundNumber,
      currentGame: this.currentGameMeta,
      duelists: this.currentDuelists ? {
        redName: this.currentDuelists.red?.name,
        greenName: this.currentDuelists.green?.name,
        isMeDuelist: this.currentDuelists.red?.id === player.id || this.currentDuelists.green?.id === player.id
      } : null,
      introEndsAt: this.introEndsAt,
      gameState: this.activeEngine ? this.activeEngine.getPlayerState(player.id) : null,
      lastResult: this.lastResult,
      announcement: this.lastAnnouncement
    };
  }

  broadcastAll() {
    const tvMsg = JSON.stringify(this.getTvState());
    for (const ws of this.tvClients) {
      if (ws.readyState === WebSocket.OPEN) ws.send(tvMsg);
    }

    for (const player of this.players) {
      const ws = this.playerSockets.get(player.id);
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(this.getPlayerPayload(player)));
      }
    }
  }

  attachToServer(httpServer, app) {
    const rootDir = path.join(__dirname, '..', '..');

    // Auto-detectar dominio público HTTPS cuando corre en la nube (Render/Railway/etc.)
    app.use((req, res, next) => {
      if (!this.publicUrl && req.headers.host && !req.headers.host.startsWith('localhost') && !req.headers.host.startsWith('127.0.0.1')) {
        const proto = req.headers['x-forwarded-proto'] || req.protocol || 'https';
        this.publicUrl = `${proto}://${req.headers.host}`;
      }
      next();
    });

    // Páginas HTML de Dexter Arena
    app.get('/arena', (req, res) => res.sendFile(path.join(rootDir, 'arena.html')));
    app.get('/play', (req, res) => res.sendFile(path.join(rootDir, 'play.html')));
    app.get('/arena/qrs', (req, res) => res.sendFile(path.join(rootDir, 'arena-qrs.html')));

    // Endpoints REST auxiliares
    app.get('/api/arena/info', (req, res) => {
      res.json({
        localIp: this.localIp,
        port: this.port,
        publicUrl: this.publicUrl,
        joinUrl: this.getJoinUrl(),
        aiEnabled: this.judge.isCloudAIEnabled(),
        catalog: GAME_CATALOG
      });
    });

    app.get('/api/arena/qr', async (req, res) => {
      try {
        const text = String(req.query.text || this.getJoinUrl()).slice(0, 300);
        const dataUrl = await QRCode.toDataURL(text, {
          width: 420,
          margin: 2,
          errorCorrectionLevel: 'M'
        });
        res.json({ text, dataUrl });
      } catch (err) {
        res.status(500).json({ error: err.message });
      }
    });

    // Síntesis de voz neuronal en castellano (Edge TTS + respaldo Google TTS MP3 en español)
    const ttsCache = new Map();
    app.get('/api/arena/tts', async (req, res) => {
      const text = String(req.query.text || '').trim().slice(0, 260);
      if (!text) return res.status(400).json({ error: 'Falta texto' });
      const reqVoice = String(req.query.voice || 'es-AR-TomasNeural');
      const voice = ALLOWED_SPANISH_VOICES.has(reqVoice) ? reqVoice : 'es-AR-TomasNeural';
      const cacheKey = `${voice}::${text}`;

      try {
        let mp3Buffer = ttsCache.get(cacheKey);
        if (!mp3Buffer) {
          // 1. Intento principal: Microsoft Edge Neural TTS (castellano natural)
          if (MsEdgeTTS) {
            try {
              const tts = new MsEdgeTTS();
              await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
              const { audioStream } = tts.toStream(text);
              const chunks = [];
              for await (const chunk of audioStream) chunks.push(chunk);
              if (chunks.length > 0) mp3Buffer = Buffer.concat(chunks);
            } catch (_) {}
          }

          // 2. Respaldo automático en castellano si Edge TTS no responde en datacenter
          if (!mp3Buffer || mp3Buffer.length < 500) {
            const langCode = voice.startsWith('es-ES') ? 'es-ES' : voice.startsWith('es-MX') ? 'es-MX' : 'es-419';
            const gUrl = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${langCode}&q=${encodeURIComponent(text.slice(0, 200))}`;
            const gRes = await fetch(gUrl, {
              headers: { 'User-Agent': 'Mozilla/5.0' }
            });
            if (gRes.ok) {
              mp3Buffer = Buffer.from(await gRes.arrayBuffer());
            }
          }

          if (!mp3Buffer || mp3Buffer.length < 200) {
            return res.status(502).json({ error: 'No se pudo sintetizar audio en castellano' });
          }

          if (ttsCache.size >= 40) {
            const firstKey = ttsCache.keys().next().value;
            ttsCache.delete(firstKey);
          }
          ttsCache.set(cacheKey, mp3Buffer);
        }
        res.setHeader('Content-Type', 'audio/mpeg');
        res.setHeader('Cache-Control', 'public, max-age=3600');
        res.send(mp3Buffer);
      } catch (err) {
        res.status(500).json({ error: err.message });
      }
    });

    // WebSocket Server en /ws/arena
    this.wss = new WebSocketServer({ server: httpServer, path: '/ws/arena' });
    this.wss.on('connection', (ws) => {
      let clientRole = null;
      let boundPlayerId = null;

      ws.on('message', (raw) => {
        let msg;
        try {
          msg = JSON.parse(raw.toString('utf8'));
        } catch (_) {
          return;
        }

        if (msg.type === 'register_tv') {
          clientRole = 'tv';
          this.tvClients.add(ws);
          ws.send(JSON.stringify(this.getTvState()));
          return;
        }

        if (msg.type === 'join') {
          clientRole = 'player';
          const res = this.addOrReconnectPlayer(msg, ws);
          if (res.error) {
            ws.send(JSON.stringify({ type: 'error', message: res.error }));
          } else {
            boundPlayerId = res.id;
            ws.send(JSON.stringify(this.getPlayerPayload(res)));
          }
          return;
        }

        if (clientRole === 'tv') {
          switch (msg.type) {
            case 'set_public_url':
              this.publicUrl = String(msg.url || '').trim();
              this.broadcastAll();
              break;
            case 'set_config':
              if (Number.isFinite(Number(msg.totalRounds))) {
                this.config.totalRounds = Math.max(0, Math.min(30, Number(msg.totalRounds)));
              }
              if (Array.isArray(msg.enabledGameIds) && msg.enabledGameIds.length > 0) {
                this.config.enabledGameIds = msg.enabledGameIds;
              }
              this.broadcastAll();
              break;
            case 'kick_player':
              this.removePlayer(msg.playerId);
              break;
            case 'divide_teams': {
              const r = this.divideTeams();
              if (r.error) ws.send(JSON.stringify({ type: 'error', message: r.error }));
              break;
            }
            case 'start_round':
              this.startNextRound(msg.forcedGameId || null);
              break;
            case 'skip_round':
              this.skipCurrentRound();
              break;
            case 'reset_match':
              this.resetRoom(Boolean(msg.keepPlayers));
              this.broadcastAll();
              break;
            default:
              break;
          }
          return;
        }

        if (clientRole === 'player' && boundPlayerId && msg.type === 'game_action') {
          this.handlePlayerAction(boundPlayerId, msg.action || {});
        }
      });

      ws.on('close', () => {
        if (clientRole === 'tv') {
          this.tvClients.delete(ws);
        } else if (clientRole === 'player' && boundPlayerId) {
          const p = this.players.find(pl => pl.id === boundPlayerId);
          if (p) {
            p.connected = false;
            this.broadcastAll();
          }
        }
      });
    });

    return this.wss;
  }
}

module.exports = { ArenaManager };
