/**
 * Motor modular en servidor para los 16 minijuegos de Dexter Arena.
 * Cada juego expone: { start(), handleAction(playerId, action), getPublicState(), getPlayerState(playerId), cleanup() }
 */

function otherTeam(team) {
  return team === 'ROJO' ? 'VERDE' : 'ROJO';
}

function createBaseTimers() {
  const timers = new Set();
  return {
    setTimeout(fn, ms) {
      const id = setTimeout(() => {
        timers.delete(id);
        fn();
      }, ms);
      timers.add(id);
      return id;
    },
    clearAll() {
      for (const id of timers) clearTimeout(id);
      timers.clear();
    }
  };
}

function createGameEngine(gameId, ctx) {
  const { judge, players, duelists, onUpdate, onFinish } = ctx;
  const timers = createBaseTimers();
  let finished = false;

  const finishOnce = (result) => {
    if (finished) return;
    finished = true;
    timers.clearAll();
    const points = result.points || (
      result.winnerTeam === 'ROJO' ? { ROJO: 1, VERDE: 0 }
        : result.winnerTeam === 'VERDE' ? { ROJO: 0, VERDE: 1 }
          : result.winnerTeam === 'AMBOS' ? { ROJO: 1, VERDE: 1 }
            : { ROJO: 0, VERDE: 0 }
    );
    onFinish({ ...result, points });
  };

  const getPlayer = (id) => players.find(p => p.id === id);
  const isDuelist = (id) => duelists && (duelists.red?.id === id || duelists.green?.id === id);

  // =========================================================================
  // 1. BOTÓN DE PREGUNTA Y RESPUESTA (1v1, 4 opciones, error da punto al rival)
  // =========================================================================
  if (gameId === 'buzzer-trivia') {
    const active = [duelists.red, duelists.green].filter(Boolean);
    const trivia = judge.getSharedTrivia(active);
    let buzzedBy = null;
    let answerDeadline = null;
    let roundDeadline = null;

    return {
      start() {
        roundDeadline = Date.now() + 25000;
        timers.setTimeout(() => {
          if (!buzzedBy) {
            finishOnce({ winnerTeam: 'EMPATE', reason: 'Nadie presionó el botón a tiempo.' });
          }
        }, 25000);
      },
      handleAction(playerId, action) {
        if (finished || !isDuelist(playerId)) return;
        const player = getPlayer(playerId);
        if (action.type === 'buzz' && !buzzedBy) {
          buzzedBy = playerId;
          answerDeadline = Date.now() + 10000;
          timers.clearAll();
          timers.setTimeout(() => {
            const rivalTeam = otherTeam(player.team);
            finishOnce({
              winnerTeam: rivalTeam,
              reason: `${player.name} se quedó sin tiempo. ¡Punto para ${rivalTeam}!`,
              summary: { correctOption: trivia.options[trivia.answerIndex] }
            });
          }, 10000);
          onUpdate();
        } else if (action.type === 'answer' && buzzedBy === playerId) {
          const chosen = Number(action.optionIndex);
          if (chosen === trivia.answerIndex) {
            finishOnce({
              winnerTeam: player.team,
              winnerPlayerId: player.id,
              reason: `¡${player.name} respondió correctamente: "${trivia.options[trivia.answerIndex]}"!`,
              summary: { correctOption: trivia.options[trivia.answerIndex] }
            });
          } else {
            const rivalTeam = otherTeam(player.team);
            finishOnce({
              winnerTeam: rivalTeam,
              reason: `${player.name} se equivocó. La respuesta era "${trivia.options[trivia.answerIndex]}". ¡Punto para ${rivalTeam}!`,
              summary: { correctOption: trivia.options[trivia.answerIndex] }
            });
          }
        }
      },
      getPublicState() {
        return {
          gameId,
          question: trivia.q,
          difficulty: trivia.difficulty,
          buzzedBy,
          buzzedName: buzzedBy ? getPlayer(buzzedBy)?.name : null,
          buzzedTeam: buzzedBy ? getPlayer(buzzedBy)?.team : null,
          endsAt: buzzedBy ? answerDeadline : roundDeadline
        };
      },
      getPlayerState(playerId) {
        if (!isDuelist(playerId)) return { role: 'spectator', question: trivia.q };
        if (!buzzedBy) return { role: 'duelist', phase: 'BUZZ', question: trivia.q };
        if (buzzedBy === playerId) {
          return { role: 'duelist', phase: 'ANSWER', question: trivia.q, options: trivia.options, endsAt: answerDeadline };
        }
        return { role: 'duelist', phase: 'LOCKED', lockedBy: getPlayer(buzzedBy)?.name, question: trivia.q };
      },
      cleanup() { timers.clearAll(); }
    };
  }

  // =========================================================================
  // 2. DUELO DE PREGUNTAS RANDOM ADAPTADO POR EDAD (1v1, 3 preguntas cada uno)
  // =========================================================================
  if (gameId === 'random-duel') {
    const QUESTIONS_PER_PLAYER = 3;
    const perPlayer = {};
    for (const p of [duelists.red, duelists.green]) {
      const qs = [];
      for (let i = 0; i < QUESTIONS_PER_PLAYER; i++) {
        qs.push(judge.getTriviaForAgeGroup(p.ageGroup));
      }
      perPlayer[p.id] = { questions: qs, index: 0, score: 0, done: false };
    }
    let endsAt = null;

    const checkFinish = () => {
      const r = perPlayer[duelists.red.id];
      const g = perPlayer[duelists.green.id];
      if (!r.done || !g.done) return;
      if (r.score > g.score) {
        finishOnce({ winnerTeam: 'ROJO', winnerPlayerId: duelists.red.id, reason: `${duelists.red.name} ganó ${r.score} a ${g.score} en Preguntas Random.` });
      } else if (g.score > r.score) {
        finishOnce({ winnerTeam: 'VERDE', winnerPlayerId: duelists.green.id, reason: `${duelists.green.name} ganó ${g.score} a ${r.score} en Preguntas Random.` });
      } else {
        // Muerte súbita: agregar 1 pregunta extra adaptada a cada uno
        r.questions.push(judge.getTriviaForAgeGroup(duelists.red.ageGroup));
        g.questions.push(judge.getTriviaForAgeGroup(duelists.green.ageGroup));
        r.done = false;
        g.done = false;
        endsAt = Date.now() + 20000;
        onUpdate();
      }
    };

    return {
      start() {
        endsAt = Date.now() + 45000;
        timers.setTimeout(() => {
          const r = perPlayer[duelists.red.id];
          const g = perPlayer[duelists.green.id];
          if (r.score > g.score) finishOnce({ winnerTeam: 'ROJO', winnerPlayerId: duelists.red.id, reason: `Tiempo agotado. ${duelists.red.name} ganó ${r.score} a ${g.score}.` });
          else if (g.score > r.score) finishOnce({ winnerTeam: 'VERDE', winnerPlayerId: duelists.green.id, reason: `Tiempo agotado. ${duelists.green.name} ganó ${g.score} a ${r.score}.` });
          else finishOnce({ winnerTeam: 'EMPATE', reason: `Empate ${r.score} a ${g.score} en Preguntas Random.` });
        }, 45000);
      },
      handleAction(playerId, action) {
        if (finished || !perPlayer[playerId] || action.type !== 'answer') return;
        const st = perPlayer[playerId];
        if (st.done) return;
        const currentQ = st.questions[st.index];
        if (Number(action.optionIndex) === currentQ.answerIndex) {
          st.score += 1;
        }
        st.index += 1;
        if (st.index >= st.questions.length) {
          st.done = true;
        }
        onUpdate();
        checkFinish();
      },
      getPublicState() {
        const r = perPlayer[duelists.red.id];
        const g = perPlayer[duelists.green.id];
        return {
          gameId,
          endsAt,
          red: { name: duelists.red.name, ageGroup: duelists.red.ageGroup, score: r.score, progress: `${Math.min(r.index, r.questions.length)}/${r.questions.length}`, done: r.done },
          green: { name: duelists.green.name, ageGroup: duelists.green.ageGroup, score: g.score, progress: `${Math.min(g.index, g.questions.length)}/${g.questions.length}`, done: g.done }
        };
      },
      getPlayerState(playerId) {
        const st = perPlayer[playerId];
        if (!st) return { role: 'spectator' };
        if (st.done) return { role: 'duelist', done: true, score: st.score, total: st.questions.length };
        const q = st.questions[st.index];
        return {
          role: 'duelist',
          done: false,
          questionIndex: st.index + 1,
          totalQuestions: st.questions.length,
          score: st.score,
          difficulty: q.difficulty,
          question: q.q,
          options: q.options,
          endsAt
        };
      },
      cleanup() { timers.clearAll(); }
    };
  }

  // =========================================================================
  // 3. ROMPECABEZAS 3x3 (1v1)
  // =========================================================================
  if (gameId === 'puzzle') {
    const theme = judge.getPuzzleTheme();
    // Generar mezcla determinística compartida (ambos reciben exactamente el mismo desorden)
    const initialOrder = [0, 1, 2, 3, 4, 5, 6, 7, 8];
    for (let i = initialOrder.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [initialOrder[i], initialOrder[j]] = [initialOrder[j], initialOrder[i]];
    }
    if (initialOrder.every((v, i) => v === i)) {
      [initialOrder[0], initialOrder[1]] = [initialOrder[1], initialOrder[0]];
    }
    const progress = { [duelists.red.id]: 0, [duelists.green.id]: 0 };
    let endsAt = null;

    return {
      start() {
        endsAt = Date.now() + 45000;
        timers.setTimeout(() => {
          const r = progress[duelists.red.id];
          const g = progress[duelists.green.id];
          if (r > g) finishOnce({ winnerTeam: 'ROJO', winnerPlayerId: duelists.red.id, reason: `${duelists.red.name} avanzó más en el rompecabezas (${r}/9 piezas).` });
          else if (g > r) finishOnce({ winnerTeam: 'VERDE', winnerPlayerId: duelists.green.id, reason: `${duelists.green.name} avanzó más en el rompecabezas (${g}/9 piezas).` });
          else finishOnce({ winnerTeam: 'EMPATE', reason: `Empate en el rompecabezas (${r}/9 piezas).` });
        }, 45000);
      },
      handleAction(playerId, action) {
        if (finished || !isDuelist(playerId)) return;
        const player = getPlayer(playerId);
        if (action.type === 'puzzle_progress') {
          const correctCount = Math.max(0, Math.min(9, Number(action.correctCount) || 0));
          progress[playerId] = correctCount;
          if (correctCount === 9 || action.solved) {
            finishOnce({
              winnerTeam: player.team,
              winnerPlayerId: player.id,
              reason: `¡${player.name} completó el rompecabezas primero!`
            });
          } else {
            onUpdate();
          }
        }
      },
      getPublicState() {
        return {
          gameId,
          theme,
          endsAt,
          redProgress: progress[duelists.red.id],
          greenProgress: progress[duelists.green.id]
        };
      },
      getPlayerState(playerId) {
        if (!isDuelist(playerId)) return { role: 'spectator', theme };
        return { role: 'duelist', theme, initialOrder, endsAt };
      },
      cleanup() { timers.clearAll(); }
    };
  }

  // =========================================================================
  // 4. ACERTIJO (1v1)
  // =========================================================================
  if (gameId === 'riddle') {
    const riddle = judge.getRiddle([duelists.red, duelists.green]);
    const attempts = [];
    let endsAt = null;

    return {
      start() {
        endsAt = Date.now() + 30000;
        timers.setTimeout(() => {
          finishOnce({
            winnerTeam: 'EMPATE',
            reason: `Nadie adivinó el acertijo. La respuesta era: "${riddle.answers[0]}".`
          });
        }, 30000);
      },
      handleAction(playerId, action) {
        if (finished || !isDuelist(playerId) || action.type !== 'riddle_guess') return;
        const player = getPlayer(playerId);
        const text = String(action.text || '').trim().slice(0, 80);
        if (!text) return;
        attempts.unshift({ playerId, name: player.name, team: player.team, text });
        if (attempts.length > 8) attempts.pop();

        if (judge.validateRiddleAnswer(riddle, text)) {
          finishOnce({
            winnerTeam: player.team,
            winnerPlayerId: player.id,
            reason: `¡${player.name} adivinó el acertijo con "${text}"!`
          });
        } else {
          onUpdate();
        }
      },
      getPublicState() {
        return { gameId, riddle: riddle.q, attempts, endsAt };
      },
      getPlayerState(playerId) {
        if (!isDuelist(playerId)) return { role: 'spectator', riddle: riddle.q };
        return { role: 'duelist', riddle: riddle.q, endsAt };
      },
      cleanup() { timers.clearAll(); }
    };
  }

  // =========================================================================
  // 5. NOTA SOSTENIDA / VOCAL CON MICRÓFONO (1v1)
  // =========================================================================
  if (gameId === 'hold-vowel') {
    const vowel = judge.getVowel();
    const levels = { [duelists.red.id]: 0, [duelists.green.id]: 0 };
    const startedAt = Date.now();
    let endsAt = null;

    return {
      start() {
        endsAt = Date.now() + 35000;
        timers.setTimeout(() => {
          finishOnce({ winnerTeam: 'EMPATE', reason: `¡Pulmones de acero! Ambos sostuvieron la "${vowel}" hasta el final.` });
        }, 35000);
      },
      handleAction(playerId, action) {
        if (finished || !isDuelist(playerId)) return;
        const player = getPlayer(playerId);
        if (action.type === 'vowel_level') {
          levels[playerId] = Number(action.level) || 0;
          onUpdate();
        } else if (action.type === 'vowel_drop') {
          const secs = ((Date.now() - startedAt) / 1000).toFixed(1);
          const winnerTeam = otherTeam(player.team);
          finishOnce({
            winnerTeam,
            reason: `${player.name} cortó la vocal "${vowel}" a los ${secs}s para respirar. ¡Gana ${winnerTeam}!`
          });
        }
      },
      getPublicState() {
        return {
          gameId,
          vowel,
          endsAt,
          redLevel: levels[duelists.red.id],
          greenLevel: levels[duelists.green.id]
        };
      },
      getPlayerState(playerId) {
        if (!isDuelist(playerId)) return { role: 'spectator', vowel };
        return { role: 'duelist', vowel, endsAt };
      },
      cleanup() { timers.clearAll(); }
    };
  }

  // =========================================================================
  // 6. NO PESTAÑEES (1v1, cámara)
  // =========================================================================
  if (gameId === 'no-blink') {
    const startedAt = Date.now();
    let endsAt = null;
    const ready = { [duelists.red.id]: false, [duelists.green.id]: false };

    return {
      start() {
        endsAt = Date.now() + 45000;
        timers.setTimeout(() => {
          finishOnce({ winnerTeam: 'EMPATE', reason: '¡Increíble! Ambos aguantaron 45 segundos sin pestañear.' });
        }, 45000);
      },
      handleAction(playerId, action) {
        if (finished || !isDuelist(playerId)) return;
        const player = getPlayer(playerId);
        if (action.type === 'camera_ready') {
          ready[playerId] = true;
          onUpdate();
        } else if (action.type === 'blink_detected') {
          const secs = ((Date.now() - startedAt) / 1000).toFixed(1);
          const winnerTeam = otherTeam(player.team);
          finishOnce({
            winnerTeam,
            reason: `¡${player.name} pestañeó a los ${secs}s! Punto para el Equipo ${winnerTeam}.`
          });
        }
      },
      getPublicState() {
        return { gameId, endsAt, redReady: ready[duelists.red.id], greenReady: ready[duelists.green.id] };
      },
      getPlayerState(playerId) {
        if (!isDuelist(playerId)) return { role: 'spectator' };
        return { role: 'duelist', mode: 'no-blink', endsAt };
      },
      cleanup() { timers.clearAll(); }
    };
  }

  // =========================================================================
  // 7. MARATÓN DE PESTAÑEOS (1v1, 15 segundos)
  // =========================================================================
  if (gameId === 'blink-marathon') {
    const counts = { [duelists.red.id]: 0, [duelists.green.id]: 0 };
    let endsAt = null;

    return {
      start() {
        endsAt = Date.now() + 15000;
        timers.setTimeout(() => {
          const r = counts[duelists.red.id];
          const g = counts[duelists.green.id];
          if (r > g) finishOnce({ winnerTeam: 'ROJO', winnerPlayerId: duelists.red.id, reason: `${duelists.red.name} ganó con ${r} pestañeos contra ${g}.` });
          else if (g > r) finishOnce({ winnerTeam: 'VERDE', winnerPlayerId: duelists.green.id, reason: `${duelists.green.name} ganó con ${g} pestañeos contra ${r}.` });
          else finishOnce({ winnerTeam: 'EMPATE', reason: `Empate exacto con ${r} pestañeos cada uno.` });
        }, 15000);
      },
      handleAction(playerId, action) {
        if (finished || !isDuelist(playerId)) return;
        if (action.type === 'blink_count') {
          counts[playerId] = Math.max(counts[playerId], Number(action.count) || 0);
          onUpdate();
        }
      },
      getPublicState() {
        return { gameId, endsAt, redCount: counts[duelists.red.id], greenCount: counts[duelists.green.id] };
      },
      getPlayerState(playerId) {
        if (!isDuelist(playerId)) return { role: 'spectator' };
        return { role: 'duelist', mode: 'blink-marathon', endsAt, count: counts[playerId] };
      },
      cleanup() { timers.clearAll(); }
    };
  }

  // =========================================================================
  // 8. VELOCIDAD DE VOCABULARIO (1v1, 15s: animales / frutas-objetos con letra)
  // =========================================================================
  if (gameId === 'vocab-rush') {
    const challenge = judge.getVocabChallenge();
    const wordsByPlayer = { [duelists.red.id]: new Set(), [duelists.green.id]: new Set() };
    let endsAt = null;

    return {
      start() {
        endsAt = Date.now() + 15000;
        timers.setTimeout(() => {
          const r = wordsByPlayer[duelists.red.id].size;
          const g = wordsByPlayer[duelists.green.id].size;
          if (r > g) finishOnce({ winnerTeam: 'ROJO', winnerPlayerId: duelists.red.id, reason: `${duelists.red.name} nombró ${r} válidos contra ${g}.` });
          else if (g > r) finishOnce({ winnerTeam: 'VERDE', winnerPlayerId: duelists.green.id, reason: `${duelists.green.name} nombró ${g} válidos contra ${r}.` });
          else finishOnce({ winnerTeam: 'EMPATE', reason: `Empate con ${r} palabras válidas cada uno.` });
        }, 15000);
      },
      handleAction(playerId, action) {
        if (finished || !isDuelist(playerId) || action.type !== 'vocab_word') return;
        const raw = String(action.text || '');
        // Permitir varias palabras separadas por espacio/coma (útil en dictado continuo)
        const parts = raw.split(/[,;\n\s]+/).filter(Boolean);
        let added = false;
        for (const part of parts) {
          const check = judge.validateVocabWord(part, challenge.category, challenge.requiredLetter);
          if (check.valid && !wordsByPlayer[playerId].has(check.normalized)) {
            wordsByPlayer[playerId].add(check.normalized);
            added = true;
          }
        }
        if (added) onUpdate();
      },
      getPublicState() {
        return {
          gameId,
          challenge,
          endsAt,
          redWords: Array.from(wordsByPlayer[duelists.red.id]),
          greenWords: Array.from(wordsByPlayer[duelists.green.id])
        };
      },
      getPlayerState(playerId) {
        if (!isDuelist(playerId)) return { role: 'spectator', challenge };
        return {
          role: 'duelist',
          challenge,
          endsAt,
          acceptedWords: Array.from(wordsByPlayer[playerId])
        };
      },
      cleanup() { timers.clearAll(); }
    };
  }

  // =========================================================================
  // 9. REFLEJOS: LUZ VERDE (1v1)
  // =========================================================================
  if (gameId === 'red-light') {
    let light = 'RED';
    let greenAt = null;

    return {
      start() {
        const delayMs = 2000 + Math.floor(Math.random() * 4000);
        timers.setTimeout(() => {
          light = 'GREEN';
          greenAt = Date.now();
          onUpdate();
          timers.setTimeout(() => {
            finishOnce({ winnerTeam: 'EMPATE', reason: 'Nadie tocó la pantalla cuando se puso verde.' });
          }, 8000);
        }, delayMs);
      },
      handleAction(playerId, action) {
        if (finished || !isDuelist(playerId) || action.type !== 'tap_react') return;
        const player = getPlayer(playerId);
        if (light === 'RED') {
          const winnerTeam = otherTeam(player.team);
          finishOnce({
            winnerTeam,
            reason: `¡Salida en falso! ${player.name} tocó en ROJO. Punto para ${winnerTeam}.`
          });
        } else {
          const reactionMs = Math.max(1, Date.now() - greenAt);
          finishOnce({
            winnerTeam: player.team,
            winnerPlayerId: player.id,
            reason: `¡Reflejos relámpago! ${player.name} tocó en ${reactionMs} ms.`
          });
        }
      },
      getPublicState() {
        return { gameId, light };
      },
      getPlayerState(playerId) {
        if (!isDuelist(playerId)) return { role: 'spectator', light };
        return { role: 'duelist', light };
      },
      cleanup() { timers.clearAll(); }
    };
  }

  // =========================================================================
  // 10. ESTATUA / PULSO FIRME (1v1, 15s, menor movimiento gana)
  // =========================================================================
  if (gameId === 'statue') {
    const motion = { [duelists.red.id]: 0, [duelists.green.id]: 0 };
    let endsAt = null;

    return {
      start() {
        endsAt = Date.now() + 15000;
        timers.setTimeout(() => {
          const r = Number(motion[duelists.red.id].toFixed(1));
          const g = Number(motion[duelists.green.id].toFixed(1));
          if (r < g) finishOnce({ winnerTeam: 'ROJO', winnerPlayerId: duelists.red.id, reason: `${duelists.red.name} fue una estatua (movimiento ${r} vs ${g}).` });
          else if (g < r) finishOnce({ winnerTeam: 'VERDE', winnerPlayerId: duelists.green.id, reason: `${duelists.green.name} fue una estatua (movimiento ${g} vs ${r}).` });
          else finishOnce({ winnerTeam: 'EMPATE', reason: `Empate perfecto de pulso firme (${r}).` });
        }, 15000);
      },
      handleAction(playerId, action) {
        if (finished || !isDuelist(playerId) || action.type !== 'motion_sample') return;
        motion[playerId] += Math.max(0, Number(action.delta) || 0);
        onUpdate();
      },
      getPublicState() {
        return {
          gameId,
          endsAt,
          redMotion: Number(motion[duelists.red.id].toFixed(1)),
          greenMotion: Number(motion[duelists.green.id].toFixed(1))
        };
      },
      getPlayerState(playerId) {
        if (!isDuelist(playerId)) return { role: 'spectator' };
        return { role: 'duelist', mode: 'statue', endsAt, totalMotion: Number(motion[playerId].toFixed(1)) };
      },
      cleanup() { timers.clearAll(); }
    };
  }

  // =========================================================================
  // 11. AGITADOR EXTREMO (1v1, 10s, mayor energía gana)
  // =========================================================================
  if (gameId === 'shaker') {
    const energy = { [duelists.red.id]: 0, [duelists.green.id]: 0 };
    let endsAt = null;

    return {
      start() {
        endsAt = Date.now() + 10000;
        timers.setTimeout(() => {
          const r = Math.round(energy[duelists.red.id]);
          const g = Math.round(energy[duelists.green.id]);
          if (r > g) finishOnce({ winnerTeam: 'ROJO', winnerPlayerId: duelists.red.id, reason: `${duelists.red.name} agitó más fuerte (${r} pts vs ${g} pts).` });
          else if (g > r) finishOnce({ winnerTeam: 'VERDE', winnerPlayerId: duelists.green.id, reason: `${duelists.green.name} agitó más fuerte (${g} pts vs ${r} pts).` });
          else finishOnce({ winnerTeam: 'EMPATE', reason: `Empate en Agitador Extremo (${r} pts).` });
        }, 10000);
      },
      handleAction(playerId, action) {
        if (finished || !isDuelist(playerId) || action.type !== 'motion_sample') return;
        energy[playerId] += Math.max(0, Number(action.delta) || 0);
        onUpdate();
      },
      getPublicState() {
        return {
          gameId,
          endsAt,
          redEnergy: Math.round(energy[duelists.red.id]),
          greenEnergy: Math.round(energy[duelists.green.id])
        };
      },
      getPlayerState(playerId) {
        if (!isDuelist(playerId)) return { role: 'spectator' };
        return { role: 'duelist', mode: 'shaker', endsAt, energy: Math.round(energy[playerId]) };
      },
      cleanup() { timers.clearAll(); }
    };
  }

  // =========================================================================
  // 12. IMITA LA CARA (1v1, cámara)
  // =========================================================================
  if (gameId === 'face-mimic') {
    const expression = judge.getFaceExpression();
    const confidence = { [duelists.red.id]: 0, [duelists.green.id]: 0 };
    let endsAt = null;

    return {
      start() {
        endsAt = Date.now() + 25000;
        timers.setTimeout(() => {
          finishOnce({ winnerTeam: 'EMPATE', reason: `Nadie logró sostener la expresión "${expression.label}" a tiempo.` });
        }, 25000);
      },
      handleAction(playerId, action) {
        if (finished || !isDuelist(playerId)) return;
        const player = getPlayer(playerId);
        if (action.type === 'face_progress') {
          confidence[playerId] = Math.round(Number(action.score) || 0);
          onUpdate();
        } else if (action.type === 'face_matched') {
          finishOnce({
            winnerTeam: player.team,
            winnerPlayerId: player.id,
            reason: `¡${player.name} imitó "${expression.label}" primero!`
          });
        }
      },
      getPublicState() {
        return {
          gameId,
          expression,
          endsAt,
          redScore: confidence[duelists.red.id],
          greenScore: confidence[duelists.green.id]
        };
      },
      getPlayerState(playerId) {
        if (!isDuelist(playerId)) return { role: 'spectator', expression };
        return { role: 'duelist', mode: 'face-mimic', expression, endsAt };
      },
      cleanup() { timers.clearAll(); }
    };
  }

  // =========================================================================
  // 13. EL POLLITO EN EL GLOBO (GRUPAL, Cámara + QR en cabeza, 3 intentos)
  // =========================================================================
  if (gameId === 'chick-balloon') {
    const MAX_ATTEMPTS = 3;
    const validQrPlayers = players.filter(p => p.qrCode);
    const hiddenHolder = validQrPlayers[Math.floor(Math.random() * validQrPlayers.length)];
    const hiddenQr = hiddenHolder ? hiddenHolder.qrCode : 'DEXTER:ROJO:1';
    const poppedQrs = new Set();
    const attemptsLeft = {};
    const lastFeedback = {};
    for (const p of players) attemptsLeft[p.id] = MAX_ATTEMPTS;
    let endsAt = null;

    const allOutOfAttempts = () => players.every(p => (attemptsLeft[p.id] || 0) <= 0);

    return {
      start() {
        endsAt = Date.now() + 60000;
        timers.setTimeout(() => {
          finishOnce({
            winnerTeam: 'EMPATE',
            reason: `¡Se acabó el tiempo! El pollito estaba escondido sobre ${hiddenHolder?.qrLabel || hiddenQr} (${hiddenHolder?.name || ''}).`
          });
        }, 60000);
      },
      handleAction(playerId, action) {
        if (finished || action.type !== 'balloon_pop') return;
        const player = getPlayer(playerId);
        if (!player) return;
        const targetQr = String(action.qrCode || '').trim().toUpperCase();

        if ((attemptsLeft[playerId] || 0) <= 0) {
          lastFeedback[playerId] = { ok: false, msg: 'Ya agotaste tus 3 intentos.' };
          onUpdate();
          return;
        }
        if (targetQr === player.qrCode) {
          lastFeedback[playerId] = { ok: false, msg: '¡No puedes reventar tu propio globo!' };
          onUpdate();
          return;
        }
        const targetPlayer = players.find(p => p.qrCode === targetQr);
        if (!targetPlayer) {
          lastFeedback[playerId] = { ok: false, msg: 'Ese código QR no pertenece a un jugador activo.' };
          onUpdate();
          return;
        }
        if (poppedQrs.has(targetQr)) {
          lastFeedback[playerId] = { ok: false, msg: `El globo de ${targetPlayer.qrLabel} ya fue reventado y estaba vacío.` };
          onUpdate();
          return;
        }

        attemptsLeft[playerId] -= 1;
        poppedQrs.add(targetQr);

        if (targetQr === hiddenQr) {
          finishOnce({
            winnerTeam: player.team,
            winnerPlayerId: player.id,
            reason: `¡🐣 ${player.name} (${player.qrLabel}) encontró al pollito en el globo de ${targetPlayer.name} (${targetPlayer.qrLabel})!`
          });
          return;
        }

        lastFeedback[playerId] = {
          ok: false,
          empty: true,
          targetLabel: targetPlayer.qrLabel,
          msg: `💨 ¡Vacío! No estaba en ${targetPlayer.qrLabel}. Te quedan ${attemptsLeft[playerId]} intentos.`
        };

        if (allOutOfAttempts()) {
          finishOnce({
            winnerTeam: 'EMPATE',
            reason: `Todos agotaron sus 3 intentos. El pollito estaba en ${hiddenHolder?.qrLabel} (${hiddenHolder?.name}).`
          });
          return;
        }
        onUpdate();
      },
      getPublicState() {
        return {
          gameId,
          endsAt,
          poppedLabels: Array.from(poppedQrs).map(qr => players.find(p => p.qrCode === qr)?.qrLabel || qr),
          totalBalloons: validQrPlayers.length
        };
      },
      getPlayerState(playerId) {
        return {
          role: 'group',
          attemptsLeft: attemptsLeft[playerId] ?? 0,
          maxAttempts: MAX_ATTEMPTS,
          poppedQrs: Array.from(poppedQrs),
          myQrCode: getPlayer(playerId)?.qrCode,
          feedback: lastFeedback[playerId] || null,
          endsAt
        };
      },
      cleanup() { timers.clearAll(); }
    };
  }

  // =========================================================================
  // 14. BOMBA DE TIEMPO (GRUPAL, pasar por QR o pregunta relámpago)
  // =========================================================================
  if (gameId === 'time-bomb') {
    let holder = players[Math.floor(Math.random() * players.length)];
    let currentQuestion = judge.getTriviaForAgeGroup(holder.ageGroup);
    let passCount = 0;
    const fuseMs = 20000 + Math.floor(Math.random() * 15000);

    const passTo = (newHolder) => {
      holder = newHolder;
      passCount += 1;
      currentQuestion = judge.getTriviaForAgeGroup(holder.ageGroup);
      onUpdate();
    };

    return {
      start() {
        timers.setTimeout(() => {
          const winnerTeam = otherTeam(holder.team);
          finishOnce({
            winnerTeam,
            reason: `💥 ¡BOOM! La bomba explotó en manos de ${holder.name} (${holder.qrLabel}). ¡Punto para el Equipo ${winnerTeam}!`
          });
        }, fuseMs);
      },
      handleAction(playerId, action) {
        if (finished || holder.id !== playerId) return;
        if (action.type === 'bomb_scan') {
          const targetQr = String(action.qrCode || '').trim().toUpperCase();
          if (targetQr === holder.qrCode) return;
          const target = players.find(p => p.qrCode === targetQr);
          if (target) passTo(target);
        } else if (action.type === 'bomb_answer') {
          if (Number(action.optionIndex) === currentQuestion.answerIndex) {
            const rivals = players.filter(p => p.team !== holder.team);
            const target = rivals[Math.floor(Math.random() * rivals.length)] || players.find(p => p.id !== holder.id);
            if (target) passTo(target);
          } else {
            // Nueva pregunta si falla
            currentQuestion = judge.getTriviaForAgeGroup(holder.ageGroup);
            onUpdate();
          }
        }
      },
      getPublicState() {
        return {
          gameId,
          holderId: holder.id,
          holderName: holder.name,
          holderTeam: holder.team,
          holderQrLabel: holder.qrLabel,
          passCount
        };
      },
      getPlayerState(playerId) {
        const hasBomb = holder.id === playerId;
        return {
          role: 'group',
          hasBomb,
          holderName: holder.name,
          holderTeam: holder.team,
          myQrCode: getPlayer(playerId)?.qrCode,
          question: hasBomb ? { q: currentQuestion.q, options: currentQuestion.options } : null
        };
      },
      cleanup() { timers.clearAll(); }
    };
  }

  // =========================================================================
  // 15. GUERRA DE TOQUES / TUG OF WAR (GRUPAL, 15 segundos)
  // =========================================================================
  if (gameId === 'tug-of-war') {
    const taps = { ROJO: 0, VERDE: 0 };
    const byPlayer = {};
    let endsAt = null;

    return {
      start() {
        endsAt = Date.now() + 15000;
        timers.setTimeout(() => {
          if (taps.ROJO > taps.VERDE) finishOnce({ winnerTeam: 'ROJO', reason: `¡El Equipo Rojo arrastró la cuerda (${taps.ROJO} vs ${taps.VERDE} toques)!` });
          else if (taps.VERDE > taps.ROJO) finishOnce({ winnerTeam: 'VERDE', reason: `¡El Equipo Verde arrastró la cuerda (${taps.VERDE} vs ${taps.ROJO} toques)!` });
          else finishOnce({ winnerTeam: 'EMPATE', reason: `¡Empate exacto en la Guerra de Toques (${taps.ROJO} cada equipo)!` });
        }, 15000);
      },
      handleAction(playerId, action) {
        if (finished || action.type !== 'tug_taps') return;
        const player = getPlayer(playerId);
        if (!player) return;
        const count = Math.max(0, Math.min(25, Number(action.count) || 1));
        taps[player.team] += count;
        byPlayer[playerId] = (byPlayer[playerId] || 0) + count;
        onUpdate();
      },
      getPublicState() {
        const total = taps.ROJO + taps.VERDE;
        const position = total === 0 ? 50 : Math.round((taps.VERDE / total) * 100);
        return { gameId, taps, position, endsAt };
      },
      getPlayerState(playerId) {
        return { role: 'group', myTaps: byPlayer[playerId] || 0, endsAt };
      },
      cleanup() { timers.clearAll(); }
    };
  }

  // =========================================================================
  // 16. EL IMPOSTOR (GRUPAL, 1 impostor Rojo + 1 impostor Verde, 1 palabra, 1 ronda)
  // =========================================================================
  if (gameId === 'impostor') {
    const secretWord = judge.getImpostorWord();
    const redTeam = players.filter(p => p.team === 'ROJO');
    const greenTeam = players.filter(p => p.team === 'VERDE');
    const redImpostor = redTeam[Math.floor(Math.random() * redTeam.length)];
    const greenImpostor = greenTeam[Math.floor(Math.random() * greenTeam.length)];

    let phase = 'CLUE'; // CLUE -> VOTE
    const clues = {};   // playerId -> 1 word
    const votes = {};   // voterId -> targetPlayerId
    let phaseEndsAt = null;

    const tallyVotesForTeam = (teamPlayers, impostor) => {
      const counts = {};
      for (const p of teamPlayers) {
        const v = votes[p.id];
        if (v) counts[v] = (counts[v] || 0) + 1;
      }
      let topId = null;
      let topCount = 0;
      let tie = false;
      for (const [id, c] of Object.entries(counts)) {
        if (c > topCount) {
          topId = id;
          topCount = c;
          tie = false;
        } else if (c === topCount) {
          tie = true;
        }
      }
      return !tie && topId === impostor.id;
    };

    const resolveVotes = () => {
      const redFound = tallyVotesForTeam(redTeam, redImpostor);
      const greenFound = tallyVotesForTeam(greenTeam, greenImpostor);
      const reveal = `La palabra era "${secretWord}". Impostores: ${redImpostor.name} (Rojo) y ${greenImpostor.name} (Verde).`;

      if (redFound && !greenFound) {
        finishOnce({ winnerTeam: 'ROJO', reason: `¡Solo el Equipo Rojo atrapó a su impostor! ${reveal}` });
      } else if (greenFound && !redFound) {
        finishOnce({ winnerTeam: 'VERDE', reason: `¡Solo el Equipo Verde atrapó a su impostor! ${reveal}` });
      } else if (redFound && greenFound) {
        finishOnce({ winnerTeam: 'AMBOS', points: { ROJO: 1, VERDE: 1 }, reason: `¡Ambos equipos descubrieron a sus impostores! (+1 para cada equipo). ${reveal}` });
      } else {
        finishOnce({ winnerTeam: 'EMPATE', reason: `¡Los dos impostores sobrevivieron! Nadie suma puntos. ${reveal}` });
      }
    };

    const startVotingPhase = () => {
      if (phase === 'VOTE' || finished) return;
      phase = 'VOTE';
      phaseEndsAt = Date.now() + 25000;
      timers.clearAll();
      timers.setTimeout(resolveVotes, 25000);
      onUpdate();
    };

    return {
      start() {
        phaseEndsAt = Date.now() + 30000;
        timers.setTimeout(startVotingPhase, 30000);
      },
      handleAction(playerId, action) {
        if (finished) return;
        const player = getPlayer(playerId);
        if (!player) return;

        if (phase === 'CLUE' && action.type === 'impostor_clue' && !clues[playerId]) {
          // Solo 1 palabra
          const word = String(action.word || '').trim().split(/\s+/)[0].slice(0, 24);
          if (!word) return;
          clues[playerId] = word;
          if (Object.keys(clues).length >= players.length) {
            startVotingPhase();
          } else {
            onUpdate();
          }
        } else if (phase === 'VOTE' && action.type === 'impostor_vote' && !votes[playerId]) {
          const target = getPlayer(action.targetPlayerId);
          if (!target || target.team !== player.team) return;
          votes[playerId] = target.id;
          if (Object.keys(votes).length >= players.length) {
            resolveVotes();
          } else {
            onUpdate();
          }
        }
      },
      getPublicState() {
        return {
          gameId,
          phase,
          endsAt: phaseEndsAt,
          cluesSubmitted: Object.keys(clues).length,
          votesSubmitted: Object.keys(votes).length,
          totalPlayers: players.length,
          cluesList: phase === 'VOTE'
            ? players.map(p => ({ id: p.id, name: p.name, team: p.team, qrLabel: p.qrLabel, clue: clues[p.id] || '(sin pista)' }))
            : []
        };
      },
      getPlayerState(playerId) {
        const player = getPlayer(playerId);
        if (!player) return { role: 'spectator' };
        const isImpostor = playerId === redImpostor.id || playerId === greenImpostor.id;
        const teammates = players
          .filter(p => p.team === player.team)
          .map(p => ({ id: p.id, name: p.name, qrLabel: p.qrLabel, clue: clues[p.id] || '(sin pista)' }));
        return {
          role: 'group',
          phase,
          endsAt: phaseEndsAt,
          isImpostor,
          secretWord: isImpostor ? null : secretWord,
          myClue: clues[playerId] || null,
          myVote: votes[playerId] || null,
          teammates
        };
      },
      cleanup() { timers.clearAll(); }
    };
  }

  throw new Error(`Minijuego desconocido: ${gameId}`);
}

module.exports = { createGameEngine };
