(() => {
  const stageEl = document.getElementById('play-stage');
  const headerEl = document.getElementById('player-header');
  const myBadgeEl = document.getElementById('my-badge');
  const myNameEl = document.getElementById('my-name-hdr');
  const miniScoreEl = document.getElementById('mini-score');

  const STORAGE_TOKEN_KEY = 'dexter_arena_token';
  const STORAGE_NAME_KEY = 'dexter_arena_name';
  const STORAGE_AGE_KEY = 'dexter_arena_age';

  let ws = null;
  let state = null;
  let joined = false;
  let activeRoundKey = '';
  let sensorsUnlocked = false;

  // Estado local para juegos interactivos que no deben perderse en re-renders
  let puzzleOrder = null;
  let puzzleSelected = null;
  let tugBuffer = 0;
  let tugFlushTimer = null;
  let currentQrTarget = null;
  let secretRevealed = false;

  function send(payload) {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }

  function sendAction(action) {
    send({ type: 'game_action', action });
  }

  function stopAllSensors() {
    if (window.ArenaFaceSensor) window.ArenaFaceSensor.stop();
    if (window.ArenaQrArSensor) window.ArenaQrArSensor.stop();
    if (window.ArenaAudioSensor) {
      window.ArenaAudioSensor.stopVowelHold();
      window.ArenaAudioSensor.stopSpeech();
    }
    if (window.ArenaMotionSensor) window.ArenaMotionSensor.stop();
    if (tugFlushTimer) {
      clearInterval(tugFlushTimer);
      tugFlushTimer = null;
    }
  }

  function connect() {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    ws = new WebSocket(`${proto}//${location.host}/ws/arena`);

    ws.onopen = () => {
      const savedToken = localStorage.getItem(STORAGE_TOKEN_KEY);
      if (savedToken) {
        send({
          type: 'join',
          token: savedToken,
          name: localStorage.getItem(STORAGE_NAME_KEY) || '',
          age: localStorage.getItem(STORAGE_AGE_KEY) || ''
        });
      } else {
        renderJoinForm();
      }
    };

    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.type === 'error') {
        // Si falló reconexión por partida nueva, limpiar token y mostrar formulario
        if (!joined) {
          localStorage.removeItem(STORAGE_TOKEN_KEY);
          renderJoinForm(msg.message);
        } else {
          alert(msg.message);
        }
        return;
      }
      if (msg.type === 'player_state') {
        joined = true;
        state = msg;
        if (state.me?.token) {
          localStorage.setItem(STORAGE_TOKEN_KEY, state.me.token);
          localStorage.setItem(STORAGE_NAME_KEY, state.me.name);
          localStorage.setItem(STORAGE_AGE_KEY, String(state.me.age));
        }
        renderState();
      }
    };

    ws.onclose = () => {
      setTimeout(connect, 2000);
    };
  }

  function renderJoinForm(errorMsg = '') {
    headerEl.classList.add('hidden');
    stopAllSensors();
    stageEl.innerHTML = `
      <div class="card">
        <div class="logo-title">🎮 DEXTER ARENA</div>
        <p class="subtitle">Ingresa tu nombre y edad para unirte a la partida</p>
        ${errorMsg ? `<div class="feedback-banner">${escapeHtml(errorMsg)}</div>` : ''}
        <label class="field-label" for="inp-name">Tu nombre</label>
        <input id="inp-name" class="text-input" type="text" maxlength="20" placeholder="Ej. Mateo" autocomplete="off">
        <label class="field-label" for="inp-age">Tu edad (para adaptar preguntas si eres niño/a)</label>
        <input id="inp-age" class="text-input" type="number" min="4" max="99" placeholder="Ej. 10 o 28">
        <button id="btn-join" class="btn btn-primary">🚀 Entrar a la Sala</button>
      </div>
    `;

    document.getElementById('btn-join').addEventListener('click', async () => {
      const name = document.getElementById('inp-name').value.trim();
      const age = Number(document.getElementById('inp-age').value);
      if (!name) return alert('Escribe tu nombre para continuar.');
      if (!age || age < 4 || age > 99) return alert('Ingresa una edad válida (entre 4 y 99).');
      if (window.ArenaMotionSensor) await window.ArenaMotionSensor.requestPermissionIfNeeded();
      sensorsUnlocked = true;
      send({ type: 'join', name, age });
    });
  }

  function renderState() {
    if (!state) return;
    headerEl.classList.remove('hidden');
    myNameEl.textContent = state.me.name;
    miniScoreEl.textContent = `🔴 ${state.scores.ROJO} · ${state.scores.VERDE} 🟢`;

    myBadgeEl.className = `my-badge ${state.me.team || ''}`;
    myBadgeEl.textContent = state.me.qrLabel || 'EN ESPERA';

    const newRoundKey = `${state.phase}:${state.roundNumber}:${state.currentGame?.id || ''}`;
    const isNewRound = newRoundKey !== activeRoundKey;
    if (isNewRound) {
      stopAllSensors();
      activeRoundKey = newRoundKey;
      puzzleOrder = null;
      puzzleSelected = null;
      currentQrTarget = null;
      secretRevealed = false;
    }

    if (state.phase === 'LOBBY') {
      stageEl.innerHTML = `
        <div class="card">
          <div style="font-size:3rem">👋</div>
          <h2>¡Ya estás dentro, ${escapeHtml(state.me.name)}!</h2>
          <p class="subtitle">Perfil: <strong>${state.me.ageGroup === 'nino' ? '👶 Niño (preguntas fáciles)' : '🧑 Adulto (preguntas casuales)'}</strong></p>
          <p class="subtitle">Mira la pantalla de la TV mientras se unen todos los jugadores.</p>
          ${!sensorsUnlocked ? `<button id="btn-unlock-sensors" class="btn btn-outline">🔓 Activar sensores (iPhone/Android)</button>` : '<p style="color:#4ade80;font-weight:700">✅ Sensores listos</p>'}
        </div>
      `;
      const btnU = document.getElementById('btn-unlock-sensors');
      if (btnU) {
        btnU.addEventListener('click', async () => {
          if (window.ArenaMotionSensor) await window.ArenaMotionSensor.requestPermissionIfNeeded();
          sensorsUnlocked = true;
          renderState();
        });
      }
      return;
    }

    if (state.phase === 'TEAM_ASSIGNMENT') {
      stageEl.innerHTML = `
        <div class="card">
          <p class="subtitle">TU EQUIPO Y CÓDIGO QR DE CABEZA:</p>
          <div class="big-qr-banner ${state.me.team}">${state.me.qrLabel}</div>
          <p class="subtitle">Busca la tarjeta impresa <strong>${state.me.qrLabel}</strong> y pégatela en la cabeza.</p>
          <p style="color:#38bdf8;font-weight:700">Esperando a que el Juez Dexter inicie la Ronda 1...</p>
        </div>
      `;
      return;
    }

    if (state.phase === 'ROUND_INTRO') {
      const g = state.currentGame;
      const isActivePlayer = g.mode === 'group' || state.duelists?.isMeDuelist;
      stageEl.innerHTML = `
        <div class="card">
          <div style="font-size:3.5rem">${g.icon}</div>
          <h2>${escapeHtml(g.name)}</h2>
          <p class="subtitle">${escapeHtml(g.description)}</p>
          <div class="big-qr-banner ${isActivePlayer ? state.me.team : ''}" style="font-size:1.3rem">
            ${isActivePlayer ? '🔥 ¡TE TOCA JUGAR AHORA!' : '📣 ¡ANIMA A TU EQUIPO!'}
          </div>
        </div>
      `;
      return;
    }

    if (state.phase === 'ROUND_RESULT') {
      const r = state.lastResult || {};
      const iWon = r.winnerTeam === state.me.team || r.winnerTeam === 'AMBOS';
      stageEl.innerHTML = `
        <div class="card">
          <div style="font-size:3.5rem">${iWon ? '🎉' : r.winnerTeam === 'EMPATE' ? '🤝' : '😅'}</div>
          <h2>${iWon ? '¡GANÓ TU EQUIPO!' : r.winnerTeam === 'EMPATE' ? '¡EMPATE!' : '¡PUNTO PARA EL RIVAL!'}</h2>
          <p class="subtitle">${escapeHtml(r.reason || '')}</p>
          <p style="color:#38bdf8;font-weight:700">Esperando siguiente ronda...</p>
        </div>
      `;
      return;
    }

    if (state.phase === 'GAME_OVER') {
      const champ = state.scores.ROJO > state.scores.VERDE ? 'ROJO' : 'VERDE';
      stageEl.innerHTML = `
        <div class="card">
          <div style="font-size:4rem">🏆</div>
          <h2>${champ === state.me.team ? '¡SON CAMPEONES!' : `GANÓ EL EQUIPO ${champ}`}</h2>
          <p class="subtitle">Marcador final: 🔴 ${state.scores.ROJO} — ${state.scores.VERDE} 🟢</p>
        </div>
      `;
      return;
    }

    if (state.phase === 'ROUND_ACTIVE') {
      renderActiveGame(isNewRound);
    }
  }

  function renderActiveGame(isNewRound) {
    const g = state.currentGame;
    const gs = state.gameState || {};

    if (gs.role === 'spectator') {
      stageEl.innerHTML = `
        <div class="card">
          <div style="font-size:3rem">${g.icon}</div>
          <h2>Duelo 1 vs 1 en curso</h2>
          <p class="subtitle">🔴 ${escapeHtml(state.duelists?.redName || '')} vs 🟢 ${escapeHtml(state.duelists?.greenName || '')}</p>
          <p style="color:#94a3b8">Mira la pantalla de la TV y apoya a tu equipo.</p>
        </div>
      `;
      return;
    }

    // 1. BOTÓN DE PREGUNTA Y RESPUESTA
    if (g.id === 'buzzer-trivia') {
      if (gs.phase === 'BUZZ') {
        stageEl.innerHTML = `
          <div class="card">
            <h3>${escapeHtml(gs.question)}</h3>
            <button id="btn-buzz" class="buzzer-btn">🔔 ¡YO RESPONDO!</button>
          </div>
        `;
        document.getElementById('btn-buzz').addEventListener('pointerdown', () => sendAction({ type: 'buzz' }));
      } else if (gs.phase === 'ANSWER') {
        stageEl.innerHTML = `
          <div class="card">
            <h3 style="color:#38bdf8">¡Rápido! Elige la respuesta correcta:</h3>
            <p style="font-weight:700">${escapeHtml(gs.question)}</p>
            <div class="options-stack">
              ${(gs.options || []).map((opt, idx) => `<button class="opt-btn" data-opt="${idx}">${String.fromCharCode(65 + idx)}) ${escapeHtml(opt)}</button>`).join('')}
            </div>
          </div>
        `;
        stageEl.querySelectorAll('[data-opt]').forEach(btn => {
          btn.addEventListener('click', () => sendAction({ type: 'answer', optionIndex: Number(btn.dataset.opt) }));
        });
      } else {
        stageEl.innerHTML = `
          <div class="card">
            <div style="font-size:3rem">🔒</div>
            <h3>Pulsó primero ${escapeHtml(gs.lockedBy || '')}</h3>
            <p class="subtitle">Si se equivoca, ¡el punto será para tu equipo!</p>
          </div>
        `;
      }
      return;
    }

    // 2. DUELO DE PREGUNTAS RANDOM ADAPTADO POR EDAD
    if (g.id === 'random-duel') {
      if (gs.done) {
        stageEl.innerHTML = `
          <div class="card">
            <div style="font-size:3rem">✅</div>
            <h2>¡Terminaste tus preguntas!</h2>
            <p class="subtitle">Aciertos: <strong>${gs.score} / ${gs.total}</strong>. Esperando a tu rival...</p>
          </div>
        `;
        return;
      }
      stageEl.innerHTML = `
        <div class="card">
          <div style="display:flex;justify-content:space-between;font-size:0.85rem;color:#94a3b8;font-weight:700">
            <span>Pregunta ${gs.questionIndex} de ${gs.totalQuestions}</span>
            <span>${gs.difficulty === 'nino' ? '👶 Nivel Fácil' : '🎯 Nivel Casual'}</span>
          </div>
          <h3>${escapeHtml(gs.question)}</h3>
          <div class="options-stack">
            ${(gs.options || []).map((opt, idx) => `<button class="opt-btn" data-opt="${idx}">${String.fromCharCode(65 + idx)}) ${escapeHtml(opt)}</button>`).join('')}
          </div>
        </div>
      `;
      stageEl.querySelectorAll('[data-opt]').forEach(btn => {
        btn.addEventListener('click', () => sendAction({ type: 'answer', optionIndex: Number(btn.dataset.opt) }));
      });
      return;
    }

    // 3. ROMPECABEZAS 3x3
    if (g.id === 'puzzle') {
      if (!puzzleOrder) puzzleOrder = [...(gs.initialOrder || [1, 0, 2, 3, 4, 5, 6, 7, 8])];
      const theme = gs.theme || { bg1: '#0f172a', bg2: '#312e81', accent: '#38bdf8', emoji: '🧩', title: 'Puzzle' };
      const renderPuzzle = () => {
        stageEl.innerHTML = `
          <div class="card">
            <h3>${theme.emoji} Ordena del 1 al 9</h3>
            <p class="subtitle">Toca dos piezas para intercambiarlas</p>
            <div class="puzzle-grid">
              ${puzzleOrder.map((val, idx) => {
                const hue = 190 + val * 18;
                const isSel = puzzleSelected === idx;
                const isOk = val === idx;
                return `
                  <div class="puzzle-tile ${isSel ? 'selected' : ''} ${isOk ? 'correct' : ''}"
                       data-idx="${idx}"
                       style="background:linear-gradient(135deg, hsl(${hue},65%,32%), hsl(${hue + 25},70%,20%))">
                    <span>${val + 1}</span>
                    <small style="font-size:0.7rem;opacity:0.8">${theme.emoji}</small>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        `;
        stageEl.querySelectorAll('.puzzle-tile').forEach(tile => {
          tile.addEventListener('click', () => {
            const idx = Number(tile.dataset.idx);
            if (puzzleSelected === null) {
              puzzleSelected = idx;
              renderPuzzle();
            } else {
              [puzzleOrder[puzzleSelected], puzzleOrder[idx]] = [puzzleOrder[idx], puzzleOrder[puzzleSelected]];
              puzzleSelected = null;
              const correctCount = puzzleOrder.filter((v, i) => v === i).length;
              sendAction({ type: 'puzzle_progress', correctCount, solved: correctCount === 9 });
              renderPuzzle();
            }
          });
        });
      };
      if (isNewRound || !stageEl.querySelector('.puzzle-grid')) renderPuzzle();
      return;
    }

    // 4. ACERTIJO
    if (g.id === 'riddle') {
      if (!isNewRound && stageEl.querySelector('#riddle-input')) return;
      stageEl.innerHTML = `
        <div class="card">
          <h3>🕵️ ${escapeHtml(gs.riddle)}</h3>
          <input id="riddle-input" class="text-input" type="text" placeholder="Escribe tu respuesta..." autocomplete="off">
          <button id="btn-send-riddle" class="btn btn-primary">Enviar Respuesta</button>
          <button id="btn-voice-riddle" class="btn btn-outline">🎙️ Dictar por Voz</button>
        </div>
      `;
      const inp = document.getElementById('riddle-input');
      const submit = () => {
        const text = inp.value.trim();
        if (!text) return;
        sendAction({ type: 'riddle_guess', text });
        inp.value = '';
      };
      document.getElementById('btn-send-riddle').addEventListener('click', submit);
      inp.addEventListener('keydown', e => { if (e.key === 'Enter') submit(); });
      document.getElementById('btn-voice-riddle').addEventListener('click', () => {
        window.ArenaAudioSensor.startSpeech({
          continuous: false,
          onText: (t) => { inp.value = t; sendAction({ type: 'riddle_guess', text: t }); }
        });
      });
      return;
    }

    // 5. NOTA SOSTENIDA (MICRÓFONO)
    if (g.id === 'hold-vowel') {
      if (!isNewRound && stageEl.querySelector('#vowel-vu')) return;
      stageEl.innerHTML = `
        <div class="card">
          <h2>🎤 ¡SOSTÉN LA "${escapeHtml(gs.vowel)}"!</h2>
          <p id="vowel-status" class="subtitle">Calibrando micrófono...</p>
          <div class="vu-track"><div id="vowel-vu" class="vu-fill" style="width:0%"></div></div>
          <p class="subtitle">No cortes ni respires: si baja el sonido pierdes.</p>
        </div>
      `;
      const vu = document.getElementById('vowel-vu');
      const status = document.getElementById('vowel-status');
      window.ArenaAudioSensor.startVowelHold({
        onPhase: (ph) => {
          if (ph === 'CALIBRATING') status.textContent = '🤫 Calibrando ruido ambiente...';
          else if (ph === 'WAIT_VOICE') status.textContent = `🗣️ ¡Empieza a decir "${gs.vowel}" fuerte!`;
          else if (ph === 'HOLDING') status.textContent = '🟢 ¡SOSTENIENDO! ¡No te detengas!';
        },
        onLevel: (pct) => {
          vu.style.width = `${pct}%`;
          sendAction({ type: 'vowel_level', level: pct });
        },
        onDrop: () => {
          status.textContent = '🔴 ¡Cortaste la nota!';
          sendAction({ type: 'vowel_drop' });
        },
        onError: (err) => { status.textContent = `⚠️ ${err}`; }
      });
      return;
    }

    // 6, 7, 12: JUEGOS DE CÁMARA FACIAL (NO PESTAÑEES, MARATÓN, IMITA LA CARA)
    if (g.id === 'no-blink' || g.id === 'blink-marathon' || g.id === 'face-mimic') {
      if (!isNewRound && stageEl.querySelector('#face-video')) {
        const counter = document.getElementById('face-metric');
        if (counter && g.id === 'blink-marathon') counter.textContent = `${gs.count || 0} 👁️`;
        return;
      }
      stageEl.innerHTML = `
        <div class="card">
          <h3>${g.id === 'no-blink' ? '👀 ¡NO PESTAÑEES!' : g.id === 'blink-marathon' ? '⚡ ¡PESTAÑEA SIN PARAR (15s)!' : `${gs.expression?.emoji} ${escapeHtml(gs.expression?.label)}`}</h3>
          <div class="camera-wrap"><video id="face-video" playsinline muted></video></div>
          <div id="face-metric" style="font-size:2rem;font-weight:900;color:#38bdf8">Cargando cámara...</div>
        </div>
      `;
      const videoEl = document.getElementById('face-video');
      const metricEl = document.getElementById('face-metric');
      window.ArenaFaceSensor.start({
        videoEl,
        mode: g.id,
        expressionId: gs.expression?.id,
        onReady: () => {
          metricEl.textContent = g.id === 'no-blink' ? '👁️ ¡OJOS ABIERTOS!' : g.id === 'blink-marathon' ? '0 👁️' : '0%';
          sendAction({ type: 'camera_ready' });
        },
        onBlink: () => {
          metricEl.textContent = '💥 ¡PESTAÑEASTE!';
          sendAction({ type: 'blink_detected' });
        },
        onBlinkCount: (count) => {
          metricEl.textContent = `${count} 👁️`;
          sendAction({ type: 'blink_count', count });
        },
        onFaceProgress: (score) => {
          metricEl.textContent = `${score}%`;
          sendAction({ type: 'face_progress', score });
        },
        onFaceMatched: () => {
          metricEl.textContent = '✅ ¡LOGRADO!';
          sendAction({ type: 'face_matched' });
        },
        onError: (err) => { metricEl.textContent = `⚠️ ${err}`; }
      });
      return;
    }

    // 8. VELOCIDAD DE VOCABULARIO (15s)
    if (g.id === 'vocab-rush') {
      if (!isNewRound && stageEl.querySelector('#vocab-input')) {
        const listEl = document.getElementById('vocab-accepted');
        if (listEl) listEl.innerHTML = (gs.acceptedWords || []).map(w => `<span class="word-pill">✓ ${escapeHtml(w)}</span>`).join('');
        return;
      }
      stageEl.innerHTML = `
        <div class="card">
          <h3>🗣️ ${escapeHtml(gs.challenge?.prompt || '')}</h3>
          <input id="vocab-input" class="text-input" type="text" placeholder="Escribe y presiona Enter..." autocomplete="off">
          <button id="btn-vocab-send" class="btn btn-primary">➕ Agregar</button>
          <button id="btn-vocab-mic" class="btn btn-amber">🎙️ Dictar Continuo</button>
          <div id="vocab-accepted" class="words-list"></div>
        </div>
      `;
      const inp = document.getElementById('vocab-input');
      const pushWord = () => {
        const t = inp.value.trim();
        if (!t) return;
        sendAction({ type: 'vocab_word', text: t });
        inp.value = '';
      };
      document.getElementById('btn-vocab-send').addEventListener('click', pushWord);
      inp.addEventListener('keydown', e => { if (e.key === 'Enter') pushWord(); });
      document.getElementById('btn-vocab-mic').addEventListener('click', () => {
        window.ArenaAudioSensor.startSpeech({
          continuous: true,
          onText: (t) => sendAction({ type: 'vocab_word', text: t })
        });
      });
      return;
    }

    // 9. REFLEJOS: LUZ VERDE
    if (g.id === 'red-light') {
      stageEl.innerHTML = `
        <div id="light-pad" class="light-touch ${gs.light || 'RED'}">
          <div>${gs.light === 'GREEN' ? '⚡ ¡TOCA YA!' : '✋ ESPERA...'}</div>
          <small style="font-size:1rem;opacity:0.85;margin-top:8px">${gs.light === 'GREEN' ? '¡AHORA!' : 'Si tocas en rojo pierdes'}</small>
        </div>
      `;
      document.getElementById('light-pad').addEventListener('pointerdown', () => sendAction({ type: 'tap_react' }));
      return;
    }

    // 10 & 11. ESTATUA Y AGITADOR (ACELERÓMETRO)
    if (g.id === 'statue' || g.id === 'shaker') {
      if (!isNewRound && stageEl.querySelector('#motion-val')) {
        document.getElementById('motion-val').textContent = g.id === 'statue' ? `${gs.totalMotion || 0}` : `${gs.energy || 0}`;
        return;
      }
      stageEl.innerHTML = `
        <div class="card">
          <div style="font-size:3.5rem">${g.id === 'statue' ? '🗿' : '📳'}</div>
          <h2>${g.id === 'statue' ? '¡NO TE MUEVAS!' : '¡SACUDE EL CELULAR!'}</h2>
          <div id="motion-val" style="font-size:3rem;font-weight:900;color:#38bdf8">0</div>
          <p class="subtitle">${g.id === 'statue' ? 'Menor número gana' : '¡Más alto gana!'}</p>
        </div>
      `;
      window.ArenaMotionSensor.start({
        mode: g.id,
        onSample: (delta) => sendAction({ type: 'motion_sample', delta })
      });
      return;
    }

    // 13. EL POLLITO EN EL GLOBO (CÁMARA TRASERA + QR + GLOBO AR)
    if (g.id === 'chick-balloon') {
      if (!isNewRound && stageEl.querySelector('#ar-video')) {
        const attEl = document.getElementById('ar-attempts');
        if (attEl) attEl.textContent = `Intentos restantes: ${gs.attemptsLeft} / ${gs.maxAttempts}`;
        const fbEl = document.getElementById('ar-feedback');
        if (fbEl && gs.feedback?.msg) {
          fbEl.textContent = gs.feedback.msg;
          fbEl.classList.remove('hidden');
        }
        return;
      }
      stageEl.innerHTML = `
        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <strong>🎈 Busca al Pollito</strong>
            <span id="ar-attempts" style="color:#f59e0b;font-weight:900">Intentos: ${gs.attemptsLeft}/${gs.maxAttempts}</span>
          </div>
          <div class="camera-wrap">
            <video id="ar-video" playsinline muted></video>
            <canvas id="ar-canvas"></canvas>
          </div>
          <div id="ar-feedback" class="feedback-banner ${gs.feedback ? '' : 'hidden'}">${escapeHtml(gs.feedback?.msg || '')}</div>
          <button id="btn-pop-balloon" class="btn btn-amber" disabled>📷 Apunta al QR en la cabeza de alguien...</button>
        </div>
      `;
      const btnPop = document.getElementById('btn-pop-balloon');
      window.ArenaQrArSensor.start({
        videoEl: document.getElementById('ar-video'),
        overlayCanvas: document.getElementById('ar-canvas'),
        mode: 'balloon',
        getPoppedQrs: () => state?.gameState?.poppedQrs || [],
        onDetect: (det) => {
          currentQrTarget = det;
          if (!det) {
            btnPop.disabled = true;
            btnPop.textContent = '📷 Apunta al QR en la cabeza de alguien...';
          } else if (det.code === state.me.qrCode) {
            btnPop.disabled = true;
            btnPop.textContent = '🚫 Ese es tu propio QR';
          } else {
            btnPop.disabled = false;
            btnPop.textContent = `💥 REVENTAR GLOBO DE ${det.label}`;
          }
        },
        onError: (err) => {
          const fbEl = document.getElementById('ar-feedback');
          fbEl.textContent = `⚠️ ${err}`;
          fbEl.classList.remove('hidden');
        }
      });
      btnPop.addEventListener('click', () => {
        const target = currentQrTarget || window.ArenaQrArSensor.getCurrentTarget();
        if (target) sendAction({ type: 'balloon_pop', qrCode: target.code });
      });
      return;
    }

    // 14. BOMBA DE TIEMPO
    if (g.id === 'time-bomb') {
      if (!gs.hasBomb) {
        stopAllSensors();
        stageEl.innerHTML = `
          <div class="card">
            <div style="font-size:3.5rem">😅</div>
            <h2>¡Estás a salvo por ahora!</h2>
            <p class="subtitle">La bomba la tiene: <strong>${escapeHtml(gs.holderName)}</strong> (${gs.holderTeam})</p>
          </div>
        `;
        return;
      }
      if (navigator.vibrate) navigator.vibrate([120, 80, 120]);
      stageEl.innerHTML = `
        <div class="card" style="border-color:#ef4444">
          <div style="font-size:3rem">💣</div>
          <h2 style="color:#ef4444">¡TIENES LA BOMBA!</h2>
          <p class="subtitle">Pásala respondiendo o escaneando el QR de otro jugador:</p>
          <p style="font-weight:800">${escapeHtml(gs.question?.q || '')}</p>
          <div class="options-stack">
            ${(gs.question?.options || []).map((opt, idx) => `<button class="opt-btn" data-bopt="${idx}">${escapeHtml(opt)}</button>`).join('')}
          </div>
          <div class="camera-wrap" style="margin-top:8px"><video id="bomb-video" playsinline muted></video></div>
        </div>
      `;
      stageEl.querySelectorAll('[data-bopt]').forEach(btn => {
        btn.addEventListener('click', () => sendAction({ type: 'bomb_answer', optionIndex: Number(btn.dataset.bopt) }));
      });
      window.ArenaQrArSensor.start({
        videoEl: document.getElementById('bomb-video'),
        mode: 'scan',
        onDetect: (det) => {
          if (det && det.code !== state.me.qrCode) {
            sendAction({ type: 'bomb_scan', qrCode: det.code });
          }
        }
      });
      return;
    }

    // 15. GUERRA DE TOQUES (TUG OF WAR)
    if (g.id === 'tug-of-war') {
      if (!isNewRound && stageEl.querySelector('#btn-tug')) {
        document.getElementById('tug-count').textContent = `Tus toques: ${gs.myTaps || 0}`;
        return;
      }
      stageEl.innerHTML = `
        <button id="btn-tug" class="tug-tap-btn ${state.me.team}">
          🪢 ¡TIRA!<br><small id="tug-count" style="font-size:1.1rem">Tus toques: 0</small>
        </button>
      `;
      document.getElementById('btn-tug').addEventListener('pointerdown', () => {
        tugBuffer += 1;
      });
      tugFlushTimer = setInterval(() => {
        if (tugBuffer > 0) {
          const c = tugBuffer;
          tugBuffer = 0;
          sendAction({ type: 'tug_taps', count: c });
        }
      }, 150);
      return;
    }

    // 16. EL IMPOSTOR (1 PALABRA, 1 RONDA)
    if (g.id === 'impostor') {
      if (gs.phase === 'CLUE') {
        if (gs.myClue) {
          stageEl.innerHTML = `
            <div class="card">
              <div style="font-size:3rem">✅</div>
              <h2>Pista enviada: "${escapeHtml(gs.myClue)}"</h2>
              <p class="subtitle">Esperando a los demás jugadores para votar...</p>
            </div>
          `;
          return;
        }
        stageEl.innerHTML = `
          <div class="card">
            <h3>🎭 EL IMPOSTOR (1 sola palabra)</h3>
            <div id="secret-box" class="secret-card">
              ${secretRevealed
                ? (gs.isImpostor ? '🕵️ ¡ERES EL IMPOSTOR!' : `🔑 PALABRA: ${escapeHtml(gs.secretWord)}`)
                : '👆 Toca aquí para revelar tu rol en secreto'}
            </div>
            <input id="imp-clue-input" class="text-input" type="text" maxlength="24" placeholder="Escribe UNA sola palabra pista..." autocomplete="off">
            <button id="btn-imp-clue" class="btn btn-primary">Enviar Pista</button>
          </div>
        `;
        document.getElementById('secret-box').addEventListener('click', () => {
          secretRevealed = !secretRevealed;
          renderActiveGame(false);
        });
        document.getElementById('btn-imp-clue').addEventListener('click', () => {
          const w = document.getElementById('imp-clue-input').value.trim().split(/\s+/)[0];
          if (!w) return alert('Escribe una sola palabra.');
          sendAction({ type: 'impostor_clue', word: w });
        });
      } else {
        if (gs.myVote) {
          stageEl.innerHTML = `
            <div class="card">
              <div style="font-size:3rem">🗳️</div>
              <h2>¡Voto registrado!</h2>
              <p class="subtitle">Esperando el resultado final...</p>
            </div>
          `;
          return;
        }
        stageEl.innerHTML = `
          <div class="card">
            <h3>🗳️ ¿Quién es el IMPOSTOR del Equipo ${state.me.team}?</h3>
            <div class="options-stack">
              ${(gs.teammates || []).map(tm => `
                <button class="opt-btn" data-vote="${tm.id}">
                  <strong>${escapeHtml(tm.name)}</strong> (${tm.qrLabel}) — Pista: "${escapeHtml(tm.clue)}"
                </button>
              `).join('')}
            </div>
          </div>
        `;
        stageEl.querySelectorAll('[data-vote]').forEach(btn => {
          btn.addEventListener('click', () => sendAction({ type: 'impostor_vote', targetPlayerId: btn.dataset.vote }));
        });
      }
    }
  }

  function escapeHtml(str) {
    return String(str || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  connect();
})();
