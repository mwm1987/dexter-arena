const {
  TRIVIA_NINO,
  TRIVIA_ADULTO,
  RIDDLES_NINO,
  RIDDLES_ADULTO,
  IMPOSTOR_WORDS,
  VOCAB_BANKS,
  VOCAB_LETTERS,
  FACE_EXPRESSIONS,
  VOWELS,
  PUZZLE_THEMES,
  pickRandom
} = require('./contentBank');
const { normalizeText, getAgeGroup } = require('./networkHelper');
const { GeminiArenaBrain } = require('./geminiBrain');

/**
 * Catálogo oficial de los 16 minijuegos de Dexter Arena.
 */
const GAME_CATALOG = [
  // 12 Minijuegos 1 vs 1
  { id: 'buzzer-trivia', name: 'Botón de Pregunta y Respuesta', mode: '1v1', minPlayers: 2, sensor: 'touch', icon: '🔔', description: 'El primero en pulsar responde con 4 opciones. Si falla, el punto va al rival.' },
  { id: 'random-duel', name: 'Duelo de Preguntas Random', mode: '1v1', minPlayers: 2, sensor: 'touch', icon: '🎯', description: '3 preguntas casuales por jugador adaptadas a su edad (sin matemáticas).' },
  { id: 'puzzle', name: 'Rompecabezas Relámpago', mode: '1v1', minPlayers: 2, sensor: 'touch', icon: '🧩', description: 'Arma el rompecabezas 3×3 antes que tu rival.' },
  { id: 'riddle', name: 'Adivina el Acertijo', mode: '1v1', minPlayers: 2, sensor: 'voice-or-text', icon: '🕵️', description: 'El primero en adivinar el acertijo gana el punto.' },
  { id: 'hold-vowel', name: 'Nota Sostenida (Vocal)', mode: '1v1', minPlayers: 2, sensor: 'mic', icon: '🎤', description: 'Mantén la vocal sin cortar para respirar. El primero que baja la nota pierde.' },
  { id: 'no-blink', name: 'No Pestañees', mode: '1v1', minPlayers: 2, sensor: 'camera-face', icon: '👀', description: 'Mira a la cámara sin parpadear. El primero que pestañee pierde.' },
  { id: 'blink-marathon', name: 'Maratón de Pestañeos (15s)', mode: '1v1', minPlayers: 2, sensor: 'camera-face', icon: '⚡', description: 'Gana quien logre más parpadeos en 15 segundos.' },
  { id: 'vocab-rush', name: 'Velocidad de Vocabulario (15s)', mode: '1v1', minPlayers: 2, sensor: 'voice-or-text', icon: '🗣️', description: 'Nombra la mayor cantidad de animales o frutas/objetos con X letra en 15 seg.' },
  { id: 'red-light', name: 'Reflejos: Luz Verde', mode: '1v1', minPlayers: 2, sensor: 'touch', icon: '🚦', description: 'Espera al verde y toca primero. Si tocas en rojo, pierdes.' },
  { id: 'statue', name: 'Estatua / Pulso Firme (15s)', mode: '1v1', minPlayers: 2, sensor: 'motion', icon: '🗿', description: 'Mantén el celular completamente quieto durante 15 segundos.' },
  { id: 'shaker', name: 'Agitador Extremo (10s)', mode: '1v1', minPlayers: 2, sensor: 'motion', icon: '📳', description: 'Sacude el celular lo más rápido posible durante 10 segundos.' },
  { id: 'face-mimic', name: 'Imita la Cara', mode: '1v1', minPlayers: 2, sensor: 'camera-face', icon: '😁', description: 'Haz la expresión pedida frente a la cámara antes que tu rival.' },

  // 4 Minijuegos Grupales
  { id: 'chick-balloon', name: 'El Pollito en el Globo (AR)', mode: 'group', minPlayers: 4, sensor: 'camera-qr', icon: '🎈', description: 'Escanea el QR en la cabeza de otro jugador, apunta y revienta el globo. Máx 3 intentos.' },
  { id: 'time-bomb', name: 'Bomba de Tiempo', mode: 'group', minPlayers: 4, sensor: 'camera-qr', icon: '💣', description: 'Pasa la bomba escaneando otro QR o respondiendo una pregunta antes de que explote.' },
  { id: 'tug-of-war', name: 'Guerra de Toques', mode: 'group', minPlayers: 2, sensor: 'touch', icon: '🪢', description: 'Todo el equipo Rojo vs todo el equipo Verde tocando a toda velocidad.' },
  { id: 'impostor', name: 'El Impostor (1 Palabra)', mode: 'group', minPlayers: 6, sensor: 'touch', icon: '🎭', description: '1 impostor en Rojo y 1 en Verde. Una palabra pista, una sola ronda y a votar.' }
];

class AIJudge {
  constructor(options = {}) {
    this.ollamaUrl = options.ollamaUrl || 'http://127.0.0.1:11434/api/generate';
    this.ollamaModel = options.ollamaModel || 'qwen2.5:7b';
    this.useOllama = options.useOllama !== false;
    this.useCloudAI = options.useCloudAI !== false;
    this.brain = this.useCloudAI ? new GeminiArenaBrain(options.gemini || {}) : null;
    this._prefetching = false;
    this.reset();
  }

  isCloudAIEnabled() {
    return Boolean(this.brain && this.brain.isEnabled());
  }

  reset() {
    this.usedTriviaNino = new Set();
    this.usedTriviaAdulto = new Set();
    this.usedRiddlesNino = new Set();
    this.usedRiddlesAdulto = new Set();
    this.usedImpostorWords = new Set();
    this.usedGames = new Set();
    this.duelCounts = new Map(); // playerId -> times selected for 1v1
    this.dynamicTriviaNino = [];
    this.dynamicTriviaAdulto = [];
    this.dynamicRiddlesNino = [];
    this.dynamicRiddlesAdulto = [];
    this.dynamicImpostorWords = [];
  }

  /**
   * Precarga en segundo plano lotes frescos de preguntas, acertijos y palabras usando Gemini API.
   * Nunca bloquea la partida; si falla o tarda, el juego usa el banco curado local sin cortes.
   */
  async prefetchWithAI(players = []) {
    if (!this.isCloudAIEnabled() || this._prefetching) return { generated: 0 };
    this._prefetching = true;
    let generated = 0;
    try {
      const hasChild = players.some(p => (p.ageGroup || getAgeGroup(p.age)) === 'nino');
      const tasks = [];

      if (this.dynamicTriviaAdulto.length < 4) {
        tasks.push(this.brain.generateTriviaBatch('adulto', 6).then(list => {
          this.dynamicTriviaAdulto.push(...list);
          generated += list.length;
        }));
      }
      if ((hasChild || players.length === 0) && this.dynamicTriviaNino.length < 4) {
        tasks.push(this.brain.generateTriviaBatch('nino', 6).then(list => {
          this.dynamicTriviaNino.push(...list);
          generated += list.length;
        }));
      }
      if (this.dynamicRiddlesAdulto.length < 2) {
        tasks.push(this.brain.generateRiddlesBatch(hasChild ? 'nino' : 'adulto', 3).then(list => {
          if (hasChild) this.dynamicRiddlesNino.push(...list);
          else this.dynamicRiddlesAdulto.push(...list);
          generated += list.length;
        }));
      }
      if (this.dynamicImpostorWords.length < 4) {
        tasks.push(this.brain.generateImpostorWords(8).then(list => {
          this.dynamicImpostorWords.push(...list);
          generated += list.length;
        }));
      }

      await Promise.allSettled(tasks);
    } finally {
      this._prefetching = false;
    }
    return { generated };
  }

  getCatalog() {
    return GAME_CATALOG;
  }

  getGameById(id) {
    return GAME_CATALOG.find(g => g.id === id) || null;
  }

  /**
   * Elige el siguiente minijuego respetando minPlayers, alternancia 1v1/group y sin repetir.
   */
  pickNextGame({ playerCount, roundNumber, enabledGameIds = null, preferMode = null }) {
    const allowed = GAME_CATALOG.filter(g => {
      if (playerCount < g.minPlayers) return false;
      if (Array.isArray(enabledGameIds) && enabledGameIds.length > 0 && !enabledGameIds.includes(g.id)) {
        return false;
      }
      return true;
    });

    if (allowed.length === 0) {
      return GAME_CATALOG[0];
    }

    // Alternar: cada 3ra ronda preferir grupal si hay grupales elegibles
    const desiredMode = preferMode || (roundNumber % 3 === 0 ? 'group' : '1v1');
    const modeAllowed = allowed.filter(g => g.mode === desiredMode);
    let pool = modeAllowed.filter(g => !this.usedGames.has(g.id));

    if (pool.length === 0 && preferMode && modeAllowed.length > 0) {
      // Si el modo fue pedido explícitamente, reiniciar el historial solo de ese modo
      for (const g of modeAllowed) this.usedGames.delete(g.id);
      pool = modeAllowed;
    }
    if (pool.length === 0) {
      pool = allowed.filter(g => !this.usedGames.has(g.id));
    }
    if (pool.length === 0) {
      this.usedGames.clear();
      pool = modeAllowed.length > 0 ? modeAllowed : allowed;
    }

    const chosen = pool[Math.floor(Math.random() * pool.length)];
    this.usedGames.add(chosen.id);
    return chosen;
  }

  /**
   * Selecciona un representante de ROJO y uno de VERDE de forma rotativa y justa.
   */
  pickFairPair(players) {
    const pickLeastUsed = (teamList) => {
      if (teamList.length === 0) return null;
      const sorted = [...teamList].sort((a, b) => {
        const ca = this.duelCounts.get(a.id) || 0;
        const cb = this.duelCounts.get(b.id) || 0;
        if (ca !== cb) return ca - cb;
        return Math.random() - 0.5;
      });
      const chosen = sorted[0];
      this.duelCounts.set(chosen.id, (this.duelCounts.get(chosen.id) || 0) + 1);
      return chosen;
    };

    const redPlayers = players.filter(p => p.team === 'ROJO' && p.connected !== false);
    const greenPlayers = players.filter(p => p.team === 'VERDE' && p.connected !== false);
    const redFallback = redPlayers.length > 0 ? redPlayers : players.filter(p => p.team === 'ROJO');
    const greenFallback = greenPlayers.length > 0 ? greenPlayers : players.filter(p => p.team === 'VERDE');

    return {
      red: pickLeastUsed(redFallback),
      green: pickLeastUsed(greenFallback)
    };
  }

  /**
   * Obtiene una pregunta de 4 opciones adaptada a la edad (sin matemáticas).
   * Prioriza preguntas frescas generadas por Gemini API y cae al banco curado local si hace falta.
   */
  getTriviaForAgeGroup(ageGroup) {
    if (ageGroup === 'nino') {
      if (this.dynamicTriviaNino.length > 0) {
        return this.dynamicTriviaNino.shift();
      }
      return { ...pickRandom(TRIVIA_NINO, this.usedTriviaNino), difficulty: 'nino' };
    }
    if (this.dynamicTriviaAdulto.length > 0) {
      return this.dynamicTriviaAdulto.shift();
    }
    return { ...pickRandom(TRIVIA_ADULTO, this.usedTriviaAdulto), difficulty: 'adulto' };
  }

  /**
   * Para una pregunta compartida (ej. Botón de P&R), si participa al menos un niño se usa nivel fácil.
   */
  getSharedTrivia(participants) {
    const hasChild = participants.some(p => (p.ageGroup || getAgeGroup(p.age)) === 'nino');
    return this.getTriviaForAgeGroup(hasChild ? 'nino' : 'adulto');
  }

  /**
   * Obtiene un acertijo adaptado (si hay niño, acertijo fácil; nunca matemáticas).
   */
  getRiddle(participants) {
    const hasChild = participants.some(p => (p.ageGroup || getAgeGroup(p.age)) === 'nino');
    if (hasChild) {
      if (this.dynamicRiddlesNino.length > 0) return this.dynamicRiddlesNino.shift();
      return { ...pickRandom(RIDDLES_NINO, this.usedRiddlesNino), difficulty: 'nino' };
    }
    if (this.dynamicRiddlesAdulto.length > 0) return this.dynamicRiddlesAdulto.shift();
    return { ...pickRandom(RIDDLES_ADULTO, this.usedRiddlesAdulto), difficulty: 'adulto' };
  }

  /**
   * Valida la respuesta de un acertijo de forma instantánea (y opcionalmente semántica).
   */
  validateRiddleAnswer(riddle, rawText) {
    const norm = normalizeText(rawText);
    if (!norm || norm.length < 2) return false;
    return riddle.answers.some(ans => {
      const target = normalizeText(ans);
      return norm === target || norm.includes(target) || (norm.length >= 4 && target.includes(norm));
    });
  }

  /**
   * Elige un desafío de vocabulario (animales libres, o frutas/objetos con letra X).
   */
  getVocabChallenge() {
    const modes = [
      { category: 'animales', requiredLetter: null, prompt: '¡Nombra la mayor cantidad de ANIMALES en 15 segundos!' },
      { category: 'frutas', requiredLetter: null, prompt: '¡Nombra la mayor cantidad de FRUTAS en 15 segundos!' },
      { category: 'objetos', requiredLetter: pickRandom(VOCAB_LETTERS), prompt: null },
      { category: 'animales', requiredLetter: pickRandom(['C', 'P', 'G', 'L', 'M', 'T']), prompt: null }
    ];
    const chosen = modes[Math.floor(Math.random() * modes.length)];
    if (!chosen.prompt) {
      const catLabel = chosen.category.toUpperCase();
      chosen.prompt = `¡Nombra la mayor cantidad de ${catLabel} que empiecen con la letra "${chosen.requiredLetter}" en 15 segundos!`;
    }
    return chosen;
  }

  /**
   * Valida una palabra contra el banco curado de vocabulario y letra opcional.
   */
  validateVocabWord(rawWord, category, requiredLetter = null) {
    const norm = normalizeText(rawWord);
    if (!norm || norm.length < 2) return { valid: false, normalized: norm };

    // Tomar última o primera palabra si el usuario dictó una frase corta
    const tokens = norm.split(' ').filter(t => t.length >= 2);
    const bank = VOCAB_BANKS[category] || [];
    const bankSet = new Set(bank);

    for (const token of tokens) {
      // Soportar plurales simples (terminados en s / es)
      const candidates = [token];
      if (token.endsWith('es') && token.length > 4) candidates.push(token.slice(0, -2));
      if (token.endsWith('s') && token.length > 3) candidates.push(token.slice(0, -1));

      for (const cand of candidates) {
        if (requiredLetter && !cand.startsWith(requiredLetter.toLowerCase())) {
          continue;
        }
        if (bankSet.has(cand)) {
          return { valid: true, normalized: cand };
        }
      }
    }

    return { valid: false, normalized: norm };
  }

  getImpostorWord() {
    if (this.dynamicImpostorWords.length > 0) return this.dynamicImpostorWords.shift();
    return pickRandom(IMPOSTOR_WORDS, this.usedImpostorWords);
  }

  getFaceExpression() {
    return pickRandom(FACE_EXPRESSIONS);
  }

  getVowel() {
    return pickRandom(VOWELS);
  }

  getPuzzleTheme() {
    return pickRandom(PUZZLE_THEMES);
  }

  /**
   * Frase corta del Juez IA (con fallback instantáneo y opcionalmente toque de Ollama sin bloquear).
   */
  buildJudgeAnnouncement(type, ctx = {}) {
    switch (type) {
      case 'teams':
        return `¡Equipos listos! Equipo Rojo contra Equipo Verde. Peguen sus códigos QR en la cabeza y prepárense para la batalla.`;
      case 'round-1v1':
        return `¡Ronda ${ctx.round}! Duelo uno contra uno: ${ctx.redName} del Equipo Rojo contra ${ctx.greenName} del Equipo Verde en ${ctx.gameName}.`;
      case 'round-group':
        return `¡Ronda ${ctx.round}! Desafío grupal para todos: ${ctx.gameName}. ¡Prepárense!`;
      case 'result-win':
        return `¡Punto para el Equipo ${ctx.winnerTeam}! ${ctx.reason || ''}`;
      case 'result-tie':
        return `¡Empate en esta ronda! ${ctx.reason || ''}`;
      case 'tiebreaker':
        return `¡Empate total en el marcador! Vamos a una ronda de muerte súbita para definir al campeón.`;
      case 'game-over':
        return `¡Partida terminada! El gran campeón es el Equipo ${ctx.championTeam}. ¡Felicitaciones!`;
      default:
        return '¡Atentos a sus teléfonos!';
    }
  }
}

module.exports = {
  GAME_CATALOG,
  AIJudge
};
