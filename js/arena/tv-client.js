(() => {
  const stageEl = document.getElementById('tv-stage');
  const scoreRedEl = document.getElementById('score-red');
  const scoreGreenEl = document.getElementById('score-green');
  const roundBadgeEl = document.getElementById('round-badge');
  const judgeTextEl = document.getElementById('judge-text');
  const btnVoice = document.getElementById('btn-voice-toggle');
  const voiceSelect = document.getElementById('voice-select');
  const btnReset = document.getElementById('btn-reset');

  let ws = null;
  let state = null;
  let voiceEnabled = true;
  let selectedVoice = localStorage.getItem('dexter_arena_voice') || 'es-AR-TomasNeural';
  let currentAudio = null;
  let lastSpoken = '';
  let lastQrUrl = '';
  let cachedQrDataUrl = '';
  let tickInterval = null;

  if (voiceSelect) {
    voiceSelect.value = selectedVoice;
    voiceSelect.addEventListener('change', () => {
      selectedVoice = voiceSelect.value;
      localStorage.setItem('dexter_arena_voice', selectedVoice);
      lastSpoken = '';
      speak('¡Listo! Ahora hablo con esta voz en castellano.');
    });
  }

  let pendingAutoplayText = '';

  function speakBrowserSpanishFallback(text) {
    if (!('speechSynthesis' in window)) return;
    const voices = window.speechSynthesis.getVoices() || [];
    const esVoice = voices.find(v => /^es[-_](ar|es|mx|419|us)/i.test(v.lang)) || voices.find(v => /^es/i.test(v.lang));
    // Solo usar speechSynthesis si el sistema realmente tiene una voz en español (nunca voz inglesa robótica)
    if (!esVoice) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.voice = esVoice;
    utter.lang = esVoice.lang;
    utter.rate = 1.03;
    window.speechSynthesis.speak(utter);
  }

  function speak(text) {
    if (!voiceEnabled || !text || text === lastSpoken) return;
    lastSpoken = text;
    if (currentAudio) {
      try { currentAudio.pause(); } catch (_) {}
      currentAudio = null;
    }
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();

    const url = `/api/arena/tts?voice=${encodeURIComponent(selectedVoice)}&text=${encodeURIComponent(text)}`;
    const audio = new Audio(url);
    currentAudio = audio;
    audio.play().catch((err) => {
      if (err && err.name === 'NotAllowedError') {
        // Navegador bloqueó autoplay hasta el primer toque: reproducir al primer clic sin caer a voz robótica
        pendingAutoplayText = text;
      } else {
        speakBrowserSpanishFallback(text);
      }
    });
  }

  // Al primer clic en la TV, desbloquear el audio castellano pendiente si hubo bloqueo de autoplay
  document.addEventListener('pointerdown', () => {
    if (pendingAutoplayText && voiceEnabled) {
      const t = pendingAutoplayText;
      pendingAutoplayText = '';
      lastSpoken = '';
      speak(t);
    }
  }, { passive: true });

  btnVoice.addEventListener('click', () => {
    voiceEnabled = !voiceEnabled;
    btnVoice.textContent = voiceEnabled ? '🔊 Voz ON' : '🔇 Voz OFF';
    if (!voiceEnabled) {
      if (currentAudio) { try { currentAudio.pause(); } catch (_) {} }
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    } else if (state?.announcement) {
      lastSpoken = '';
      speak(state.announcement);
    }
  });

  btnReset.addEventListener('click', () => {
    if (confirm('¿Reiniciar toda la partida de Dexter Arena?')) {
      send({ type: 'reset_match', keepPlayers: false });
    }
  });

  function send(payload) {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }

  function connect() {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    ws = new WebSocket(`${proto}//${location.host}/ws/arena`);

    ws.onopen = () => {
      send({ type: 'register_tv' });
    };

    ws.onmessage = async (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.type === 'error') {
        alert(msg.message);
        return;
      }
      if (msg.type === 'tv_state') {
        state = msg;
        await ensureJoinQr(state.joinUrl);
        render();
      }
    };

    ws.onclose = () => {
      setTimeout(connect, 2000);
    };
  }

  async function ensureJoinQr(url) {
    if (!url || url === lastQrUrl) return;
    lastQrUrl = url;
    try {
      const res = await fetch(`/api/arena/qr?text=${encodeURIComponent(url)}`);
      const data = await res.json();
      cachedQrDataUrl = data.dataUrl || '';
    } catch (_) {}
  }

  function formatRemaining(endsAt) {
    if (!endsAt) return '';
    const sec = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
    return `${sec}s`;
  }

  function render() {
    if (!state) return;
    scoreRedEl.textContent = state.scores.ROJO;
    scoreGreenEl.textContent = state.scores.VERDE;
    judgeTextEl.textContent = state.announcement || '';
    speak(state.announcement);

    if (state.phase === 'LOBBY') {
      roundBadgeEl.textContent = `SALA DE ESPERA · ${state.players.length} JUGADORES`;
      renderLobby();
    } else if (state.phase === 'TEAM_ASSIGNMENT') {
      roundBadgeEl.textContent = 'REPARTO DE EQUIPOS Y QRs';
      renderTeamAssignment();
    } else if (state.phase === 'ROUND_INTRO') {
      roundBadgeEl.textContent = `RONDA ${state.roundNumber}${state.isTieBreaker ? ' (MUERTE SÚBITA)' : ''}`;
      renderRoundIntro();
    } else if (state.phase === 'ROUND_ACTIVE') {
      roundBadgeEl.textContent = `RONDA ${state.roundNumber} · ${state.currentGame?.name || ''}`;
      renderRoundActive();
    } else if (state.phase === 'ROUND_RESULT') {
      roundBadgeEl.textContent = `RESULTADO RONDA ${state.roundNumber}`;
      renderRoundResult();
    } else if (state.phase === 'GAME_OVER') {
      roundBadgeEl.textContent = '¡FIN DE LA PARTIDA!';
      renderGameOver();
    }
  }

  function renderLobby() {
    const chips = state.players.length === 0
      ? '<p style="color:#94a3b8;font-size:1.1rem;">Esperando jugadores... Escaneen el código QR con su celular.</p>'
      : state.players.map(p => `
          <div class="player-chip">
            <span>${p.connected ? '🟢' : '⚪'} ${escapeHtml(p.name)}</span>
            <span class="age-badge ${p.ageGroup}">${p.ageGroup === 'nino' ? `👶 ${p.age}a` : `${p.age}a`}</span>
            <button class="kick-btn" data-kick="${p.id}" title="Quitar">✕</button>
          </div>
        `).join('');

    const oddWarning = state.players.length > 0 && state.players.length % 2 !== 0
      ? `<p class="hint-warn">⚠️ Hay ${state.players.length} jugador(es). Falta 1 jugador más para tener cantidad PAR.</p>`
      : '';

    stageEl.innerHTML = `
      <div class="lobby-grid">
        <div class="qr-panel">
          <h3>📱 ESCANEA PARA UNIRTE</h3>
          ${cachedQrDataUrl ? `<img src="${cachedQrDataUrl}" alt="QR Unirse">` : '<p>Generando QR...</p>'}
          <div class="join-link">${escapeHtml(state.joinUrl)}</div>
          <div class="tunnel-box">
            <input id="tunnel-url-input" type="text" placeholder="URL HTTPS túnel (ej. https://xxx.trycloudflare.com)" value="${escapeHtml(state.publicUrl || '')}">
            <button id="btn-save-tunnel" class="icon-btn">Aplicar</button>
          </div>
          <p style="font-size:0.75rem;color:#94a3b8;margin-top:8px;">Para cámara/micrófono en iPhone/Android pega arriba tu link HTTPS del túnel.</p>
        </div>

        <div class="players-panel">
          <h2>Jugadores Conectados (${state.players.length})</h2>
          <div class="player-chips">${chips}</div>

          <div class="config-row">
            <label style="font-weight:700;color:#cbd5e1;">Duración de la partida:</label>
            <select id="rounds-select">
              <option value="5" ${state.config.totalRounds === 5 ? 'selected' : ''}>5 Rondas (Rápida)</option>
              <option value="8" ${state.config.totalRounds === 8 ? 'selected' : ''}>8 Rondas (Estándar)</option>
              <option value="12" ${state.config.totalRounds === 12 ? 'selected' : ''}>12 Rondas (Larga)</option>
              <option value="0" ${state.config.totalRounds === 0 ? 'selected' : ''}>Modo Infinito</option>
            </select>
          </div>

          <button id="btn-divide" class="primary-btn" ${state.canDivide ? '' : 'disabled'}>
            ⚡ Dividir Equipos (Rojo vs Verde)
          </button>
          ${oddWarning}
        </div>
      </div>
    `;

    stageEl.querySelectorAll('[data-kick]').forEach(btn => {
      btn.addEventListener('click', () => send({ type: 'kick_player', playerId: btn.dataset.kick }));
    });
    const btnDivide = document.getElementById('btn-divide');
    if (btnDivide) btnDivide.addEventListener('click', () => send({ type: 'divide_teams' }));

    const roundsSel = document.getElementById('rounds-select');
    if (roundsSel) roundsSel.addEventListener('change', () => send({ type: 'set_config', totalRounds: Number(roundsSel.value) }));

    const btnTunnel = document.getElementById('btn-save-tunnel');
    if (btnTunnel) {
      btnTunnel.addEventListener('click', () => {
        const val = document.getElementById('tunnel-url-input').value.trim();
        send({ type: 'set_public_url', url: val });
      });
    }
  }

  function renderTeamAssignment() {
    const reds = state.players.filter(p => p.team === 'ROJO');
    const greens = state.players.filter(p => p.team === 'VERDE');

    stageEl.innerHTML = `
      <div class="teams-grid">
        <div class="team-col red">
          <h2>🔴 EQUIPO ROJO</h2>
          ${reds.map(p => `
            <div class="roster-item">
              <span>${escapeHtml(p.name)} <small style="color:#94a3b8">(${p.age}a)</small></span>
              <span class="qr-pill">${p.qrLabel}</span>
            </div>
          `).join('')}
        </div>
        <div class="team-col green">
          <h2>🟢 EQUIPO VERDE</h2>
          ${greens.map(p => `
            <div class="roster-item">
              <span>${escapeHtml(p.name)} <small style="color:#94a3b8">(${p.age}a)</small></span>
              <span class="qr-pill">${p.qrLabel}</span>
            </div>
          `).join('')}
        </div>
      </div>
      <div class="center-stage">
        <p style="color:#cbd5e1;font-size:1.15rem;">Repartan los códigos QR impresos según la etiqueta de cada jugador y péguenlos en su cabeza.</p>
        <button id="btn-start-first" class="primary-btn">🚀 ¡Todos con su QR puesto! Empezar</button>
      </div>
    `;

    document.getElementById('btn-start-first').addEventListener('click', () => send({ type: 'start_round' }));
  }

  function renderRoundIntro() {
    const g = state.currentGame;
    const duelHtml = state.duelists
      ? `
        <div class="duel-banner">
          <div class="duelist-card red">🔴 ${escapeHtml(state.duelists.red?.name || '')} <small>(${state.duelists.red?.qrLabel || ''})</small></div>
          <div class="vs-badge">VS</div>
          <div class="duelist-card green">🟢 ${escapeHtml(state.duelists.green?.name || '')} <small>(${state.duelists.green?.qrLabel || ''})</small></div>
        </div>
      `
      : `<div class="vs-badge" style="color:#38bdf8">🌍 RONDA GRUPAL — ¡JUEGAN TODOS!</div>`;

    stageEl.innerHTML = `
      <div class="center-stage">
        <div class="game-icon-lg">${g?.icon || '🎮'}</div>
        <div class="game-title-lg">${escapeHtml(g?.name || '')}</div>
        <p class="game-desc-lg">${escapeHtml(g?.description || '')}</p>
        ${duelHtml}
        <div id="live-countdown" class="countdown-num">${formatRemaining(state.introEndsAt)}</div>
      </div>
    `;
  }

  function renderRoundActive() {
    const g = state.currentGame;
    const gs = state.gameState || {};
    let body = '';

    if (g.id === 'buzzer-trivia') {
      body = `
        <div class="question-box">${escapeHtml(gs.question || '')}</div>
        ${gs.buzzedBy
          ? `<div class="duelist-card ${gs.buzzedTeam === 'ROJO' ? 'red' : 'green'}">🔔 ¡PULSÓ ${escapeHtml(gs.buzzedName)}! Respondiendo...</div>`
          : `<p class="game-desc-lg">¡Presionen el botón en su celular para responder!</p>`}
      `;
    } else if (g.id === 'random-duel') {
      body = `
        <div class="meter-grid">
          <div class="meter-card red">
            <h3>🔴 ${escapeHtml(gs.red?.name || '')} ${gs.red?.ageGroup === 'nino' ? '(Nivel Niño)' : ''}</h3>
            <div class="meter-value">${gs.red?.score || 0} pts</div>
            <p>Pregunta ${gs.red?.progress || '0/3'} ${gs.red?.done ? '✅' : '⏳'}</p>
          </div>
          <div class="meter-card green">
            <h3>🟢 ${escapeHtml(gs.green?.name || '')} ${gs.green?.ageGroup === 'nino' ? '(Nivel Niño)' : ''}</h3>
            <div class="meter-value">${gs.green?.score || 0} pts</div>
            <p>Pregunta ${gs.green?.progress || '0/3'} ${gs.green?.done ? '✅' : '⏳'}</p>
          </div>
        </div>
      `;
    } else if (g.id === 'puzzle') {
      body = `
        <p class="game-desc-lg">Armando: <strong>${gs.theme?.emoji || '🧩'} ${escapeHtml(gs.theme?.title || '')}</strong></p>
        <div class="meter-grid">
          <div class="meter-card red">
            <h3>🔴 ${escapeHtml(state.duelists?.red?.name || '')}</h3>
            <div class="meter-value">${gs.redProgress || 0}/9</div>
            <div class="bar-track"><div class="bar-fill red" style="width:${((gs.redProgress || 0) / 9) * 100}%"></div></div>
          </div>
          <div class="meter-card green">
            <h3>🟢 ${escapeHtml(state.duelists?.green?.name || '')}</h3>
            <div class="meter-value">${gs.greenProgress || 0}/9</div>
            <div class="bar-track"><div class="bar-fill green" style="width:${((gs.greenProgress || 0) / 9) * 100}%"></div></div>
          </div>
        </div>
      `;
    } else if (g.id === 'riddle') {
      const attHtml = (gs.attempts || []).map(a => `<span class="player-chip">${a.team === 'ROJO' ? '🔴' : '🟢'} ${escapeHtml(a.name)}: "${escapeHtml(a.text)}"</span>`).join('');
      body = `
        <div class="question-box">🕵️ ${escapeHtml(gs.riddle || '')}</div>
        <div class="player-chips" style="justify-content:center">${attHtml || '<span style="color:#94a3b8">Esperando respuestas...</span>'}</div>
      `;
    } else if (g.id === 'hold-vowel') {
      body = `
        <div class="question-box">🎤 ¡SOSTENGAN LA VOCAL "${escapeHtml(gs.vowel || 'A')}" SIN RESPIRAR!</div>
        <div class="meter-grid">
          <div class="meter-card red">
            <h3>🔴 ${escapeHtml(state.duelists?.red?.name || '')}</h3>
            <div class="bar-track"><div class="bar-fill red" style="width:${Math.min(100, gs.redLevel || 0)}%"></div></div>
          </div>
          <div class="meter-card green">
            <h3>🟢 ${escapeHtml(state.duelists?.green?.name || '')}</h3>
            <div class="bar-track"><div class="bar-fill green" style="width:${Math.min(100, gs.greenLevel || 0)}%"></div></div>
          </div>
        </div>
      `;
    } else if (g.id === 'no-blink') {
      body = `
        <div class="question-box">👀 ¡NO PESTAÑEEN! El primero que cierre los ojos pierde.</div>
        <div class="duel-banner">
          <div class="duelist-card red">🔴 ${escapeHtml(state.duelists?.red?.name || '')} ${gs.redReady ? '👁️ ACTIVO' : '📷 Cargando...'}</div>
          <div class="duelist-card green">🟢 ${escapeHtml(state.duelists?.green?.name || '')} ${gs.greenReady ? '👁️ ACTIVO' : '📷 Cargando...'}</div>
        </div>
      `;
    } else if (g.id === 'blink-marathon') {
      body = `
        <div class="meter-grid">
          <div class="meter-card red">
            <h3>🔴 ${escapeHtml(state.duelists?.red?.name || '')}</h3>
            <div class="meter-value">${gs.redCount || 0} 👁️</div>
          </div>
          <div class="meter-card green">
            <h3>🟢 ${escapeHtml(state.duelists?.green?.name || '')}</h3>
            <div class="meter-value">${gs.greenCount || 0} 👁️</div>
          </div>
        </div>
      `;
    } else if (g.id === 'vocab-rush') {
      body = `
        <div class="question-box">${escapeHtml(gs.challenge?.prompt || '')}</div>
        <div class="meter-grid">
          <div class="meter-card red">
            <h3>🔴 ${escapeHtml(state.duelists?.red?.name || '')}</h3>
            <div class="meter-value">${(gs.redWords || []).length}</div>
            <p style="color:#fca5a5">${(gs.redWords || []).join(', ')}</p>
          </div>
          <div class="meter-card green">
            <h3>🟢 ${escapeHtml(state.duelists?.green?.name || '')}</h3>
            <div class="meter-value">${(gs.greenWords || []).length}</div>
            <p style="color:#6ee7b7">${(gs.greenWords || []).join(', ')}</p>
          </div>
        </div>
      `;
    } else if (g.id === 'red-light') {
      body = `
        <div class="light-box ${gs.light || 'RED'}">
          ${gs.light === 'GREEN' ? '¡TOCA YA!' : 'ESPERA...'}
        </div>
      `;
    } else if (g.id === 'statue') {
      body = `
        <p class="game-desc-lg">🗿 ¡NO SE MUEVAN! Menor movimiento gana.</p>
        <div class="meter-grid">
          <div class="meter-card red">
            <h3>🔴 ${escapeHtml(state.duelists?.red?.name || '')}</h3>
            <div class="meter-value">${gs.redMotion || 0}</div>
          </div>
          <div class="meter-card green">
            <h3>🟢 ${escapeHtml(state.duelists?.green?.name || '')}</h3>
            <div class="meter-value">${gs.greenMotion || 0}</div>
          </div>
        </div>
      `;
    } else if (g.id === 'shaker') {
      body = `
        <p class="game-desc-lg">📳 ¡SACUDAN EL CELULAR A TODA VELOCIDAD!</p>
        <div class="meter-grid">
          <div class="meter-card red">
            <h3>🔴 ${escapeHtml(state.duelists?.red?.name || '')}</h3>
            <div class="meter-value">${gs.redEnergy || 0}</div>
          </div>
          <div class="meter-card green">
            <h3>🟢 ${escapeHtml(state.duelists?.green?.name || '')}</h3>
            <div class="meter-value">${gs.greenEnergy || 0}</div>
          </div>
        </div>
      `;
    } else if (g.id === 'face-mimic') {
      body = `
        <div class="question-box">${gs.expression?.emoji || '😁'} ${escapeHtml(gs.expression?.label || '')}</div>
        <div class="meter-grid">
          <div class="meter-card red">
            <h3>🔴 ${escapeHtml(state.duelists?.red?.name || '')}</h3>
            <div class="meter-value">${gs.redScore || 0}%</div>
          </div>
          <div class="meter-card green">
            <h3>🟢 ${escapeHtml(state.duelists?.green?.name || '')}</h3>
            <div class="meter-value">${gs.greenScore || 0}%</div>
          </div>
        </div>
      `;
    } else if (g.id === 'chick-balloon') {
      body = `
        <div class="question-box">🎈🐣 ¡BUSQUEN AL POLLITO! Escaneen el QR de la cabeza de otro jugador y revienten su globo (máx. 3 intentos).</div>
        <p class="game-desc-lg">Globos reventados vacíos (${(gs.poppedLabels || []).length}/${gs.totalBalloons || 0}): <strong>${(gs.poppedLabels || []).join(', ') || 'Ninguno aún'}</strong></p>
      `;
    } else if (g.id === 'time-bomb') {
      body = `
        <div class="game-icon-lg">💣</div>
        <div class="duelist-card ${gs.holderTeam === 'ROJO' ? 'red' : 'green'}">
          LA BOMBA LA TIENE: ${escapeHtml(gs.holderName || '')} (${gs.holderQrLabel || ''})
        </div>
        <p class="game-desc-lg">¡Pásala escaneando el QR de otro jugador o respondiendo en tu celular! Pases: ${gs.passCount || 0}</p>
      `;
    } else if (g.id === 'tug-of-war') {
      const redPct = 100 - (gs.position ?? 50);
      body = `
        <div class="question-box">🪢 ¡GUERRA DE TOQUES! Todo el equipo tocando sin parar</div>
        <div class="tug-bar" style="--pos:${redPct}%"></div>
        <div class="meter-grid">
          <div class="meter-card red"><h3>🔴 ROJO</h3><div class="meter-value">${gs.taps?.ROJO || 0}</div></div>
          <div class="meter-card green"><h3>🟢 VERDE</h3><div class="meter-value">${gs.taps?.VERDE || 0}</div></div>
        </div>
      `;
    } else if (g.id === 'impostor') {
      if (gs.phase === 'CLUE') {
        body = `
          <div class="question-box">🎭 EL IMPOSTOR — Escriban 1 SOLA PALABRA pista en su celular</div>
          <p class="game-desc-lg">Pistas enviadas: <strong>${gs.cluesSubmitted || 0} / ${gs.totalPlayers || 0}</strong></p>
        `;
      } else {
        body = `
          <div class="question-box">🗳️ ¡A VOTAR! Cada equipo vota por el impostor de SU equipo (${gs.votesSubmitted || 0}/${gs.totalPlayers || 0})</div>
          <div class="clues-grid">
            ${(gs.cluesList || []).map(c => `
              <div class="clue-card ${c.team}">
                <div style="font-size:0.85rem;color:#94a3b8">${escapeHtml(c.name)} (${c.qrLabel})</div>
                <div class="clue-word">"${escapeHtml(c.clue)}"</div>
              </div>
            `).join('')}
          </div>
        `;
      }
    }

    stageEl.innerHTML = `
      <div class="center-stage">
        ${gs.endsAt ? `<div id="live-timer" class="timer-pill">⏱️ ${formatRemaining(gs.endsAt)}</div>` : ''}
        ${body}
        <button id="btn-skip-round" class="icon-btn" style="margin-top:12px;">⏭️ Saltar ronda</button>
      </div>
    `;
    document.getElementById('btn-skip-round').addEventListener('click', () => send({ type: 'skip_round' }));
  }

  function renderRoundResult() {
    const r = state.lastResult || {};
    const eligibleGames = (state.catalog || []).filter(g => state.players.length >= g.minPlayers);
    stageEl.innerHTML = `
      <div class="center-stage">
        <div class="result-card">
          <div class="result-winner ${r.winnerTeam || 'EMPATE'}">
            ${r.winnerTeam === 'ROJO' ? '🔴 ¡PUNTO PARA EL EQUIPO ROJO!'
              : r.winnerTeam === 'VERDE' ? '🟢 ¡PUNTO PARA EL EQUIPO VERDE!'
                : r.winnerTeam === 'AMBOS' ? '🎉 ¡PUNTO PARA AMBOS EQUIPOS!'
                  : '🤝 ¡EMPATE EN ESTA RONDA!'}
          </div>
          <p class="game-desc-lg">${escapeHtml(r.reason || '')}</p>
        </div>

        <button id="btn-next-round" class="primary-btn">▶️ Siguiente Ronda (Juez IA decide)</button>

        <div class="force-bar">
          <select id="force-game-select">
            <option value="">O elegir minijuego manual...</option>
            ${eligibleGames.map(g => `<option value="${g.id}">${g.icon} [${g.mode.toUpperCase()}] ${g.name}</option>`).join('')}
          </select>
          <button id="btn-force-game" class="icon-btn">🎮 Lanzar elegido</button>
        </div>
      </div>
    `;

    document.getElementById('btn-next-round').addEventListener('click', () => send({ type: 'start_round' }));
    document.getElementById('btn-force-game').addEventListener('click', () => {
      const id = document.getElementById('force-game-select').value;
      if (id) send({ type: 'start_round', forcedGameId: id });
    });
  }

  function renderGameOver() {
    const champ = state.scores.ROJO > state.scores.VERDE ? 'ROJO' : 'VERDE';
    const sorted = [...state.players].sort((a, b) => (b.wins || 0) - (a.wins || 0));
    const mvp = sorted[0];

    stageEl.innerHTML = `
      <div class="center-stage">
        <div class="game-icon-lg">🏆</div>
        <div class="result-winner ${champ}">¡CAMPEÓN: EQUIPO ${champ}!</div>
        <p class="game-desc-lg">Marcador final: 🔴 Rojo ${state.scores.ROJO} — ${state.scores.VERDE} Verde 🟢</p>
        ${mvp && mvp.wins > 0 ? `<p class="game-desc-lg">⭐ MVP de la partida: <strong>${escapeHtml(mvp.name)}</strong> (${mvp.wins} victorias individuales)</p>` : ''}
        <div style="display:flex;gap:14px;flex-wrap:wrap;justify-content:center;margin-top:12px;">
          <button id="btn-rematch" class="primary-btn">🔁 Nueva Partida (Mismos Jugadores)</button>
          <button id="btn-new-lobby" class="icon-btn">🆕 Sala Nueva</button>
        </div>
      </div>
    `;

    document.getElementById('btn-rematch').addEventListener('click', () => send({ type: 'reset_match', keepPlayers: true }));
    document.getElementById('btn-new-lobby').addEventListener('click', () => send({ type: 'reset_match', keepPlayers: false }));
  }

  function escapeHtml(str) {
    return String(str || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // Actualización fluida de relojes cada 250ms sin re-renderizar todo el DOM
  tickInterval = setInterval(() => {
    if (!state) return;
    const cd = document.getElementById('live-countdown');
    if (cd && state.introEndsAt) cd.textContent = formatRemaining(state.introEndsAt);
    const lt = document.getElementById('live-timer');
    if (lt && state.gameState?.endsAt) lt.textContent = `⏱️ ${formatRemaining(state.gameState.endsAt)}`;
  }, 250);

  connect();
})();
