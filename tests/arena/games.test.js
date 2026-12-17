const test = require('node:test');
const assert = require('node:assert/strict');
const { AIJudge } = require('../../lib/arena/aiJudge');
const { createGameEngine } = require('../../lib/arena/games');

function makePlayers(count = 6) {
  const list = [];
  for (let i = 0; i < count; i++) {
    const team = i % 2 === 0 ? 'ROJO' : 'VERDE';
    const num = Math.floor(i / 2) + 1;
    list.push({
      id: `p${i + 1}`,
      name: `Jugador ${i + 1}`,
      age: i === 0 ? 9 : 25,
      ageGroup: i === 0 ? 'nino' : 'adulto',
      team,
      qrLabel: `${team} ${num}`,
      qrCode: `DEXTER:${team}:${num}`
    });
  }
  return list;
}

test('buzzer-trivia awards point to rival on wrong answer', () => {
  const judge = new AIJudge({ useOllama: false });
  const players = makePlayers(2);
  let result = null;
  const eng = createGameEngine('buzzer-trivia', {
    judge,
    players,
    duelists: { red: players[0], green: players[1] },
    onUpdate: () => {},
    onFinish: (r) => { result = r; }
  });
  eng.start();
  eng.handleAction('p1', { type: 'buzz' });
  const p1State = eng.getPlayerState('p1');
  assert.equal(p1State.phase, 'ANSWER');
  assert.equal(p1State.options.length, 4);
  assert.equal(eng.getPlayerState('p2').phase, 'LOCKED');
  // Forzar error probando un índice que no sea correcto (o verificar consistencia)
  eng.handleAction('p1', { type: 'answer', optionIndex: 99 });
  assert.equal(result.winnerTeam, 'VERDE');
  eng.cleanup();
});

test('random-duel gives nino easy questions and adulto medium questions', () => {
  const judge = new AIJudge({ useOllama: false });
  const players = makePlayers(2); // p1 is nino (9), p2 is adulto (25)
  const eng = createGameEngine('random-duel', {
    judge,
    players,
    duelists: { red: players[0], green: players[1] },
    onUpdate: () => {},
    onFinish: () => {}
  });
  eng.start();
  assert.equal(eng.getPlayerState('p1').difficulty, 'nino');
  assert.equal(eng.getPlayerState('p2').difficulty, 'adulto');
  eng.cleanup();
});

test('red-light immediately punishes false start on RED', () => {
  const judge = new AIJudge({ useOllama: false });
  const players = makePlayers(2);
  let result = null;
  const eng = createGameEngine('red-light', {
    judge,
    players,
    duelists: { red: players[0], green: players[1] },
    onUpdate: () => {},
    onFinish: (r) => { result = r; }
  });
  eng.start();
  eng.handleAction('p1', { type: 'tap_react' });
  assert.equal(result.winnerTeam, 'VERDE');
  eng.cleanup();
});

test('chick-balloon rejects self-scan and enforces max 3 attempts', () => {
  const judge = new AIJudge({ useOllama: false });
  const players = makePlayers(6);
  let result = null;
  const eng = createGameEngine('chick-balloon', {
    judge,
    players,
    duelists: null,
    onUpdate: () => {},
    onFinish: (r) => { result = r; }
  });
  eng.start();
  // Intentar escanear su propio QR no gasta intentos
  eng.handleAction('p1', { type: 'balloon_pop', qrCode: players[0].qrCode });
  assert.equal(eng.getPlayerState('p1').attemptsLeft, 3);
  assert.match(eng.getPlayerState('p1').feedback.msg, /propio globo/i);

  // Reventar 3 globos ajenos: o encuentra el pollito o agota 3 intentos
  for (let i = 1; i <= 3 && !result; i++) {
    eng.handleAction('p1', { type: 'balloon_pop', qrCode: players[i].qrCode });
  }
  if (!result) {
    assert.equal(eng.getPlayerState('p1').attemptsLeft, 0);
  } else {
    assert.equal(result.winnerTeam, 'ROJO');
  }
  eng.cleanup();
});

test('impostor assigns 1 impostor per team and resolves per-team voting', () => {
  const judge = new AIJudge({ useOllama: false });
  const players = makePlayers(6);
  let result = null;
  const eng = createGameEngine('impostor', {
    judge,
    players,
    duelists: null,
    onUpdate: () => {},
    onFinish: (r) => { result = r; }
  });
  eng.start();

  const redImpostors = players.filter(p => p.team === 'ROJO' && eng.getPlayerState(p.id).isImpostor);
  const greenImpostors = players.filter(p => p.team === 'VERDE' && eng.getPlayerState(p.id).isImpostor);
  assert.equal(redImpostors.length, 1);
  assert.equal(greenImpostors.length, 1);

  // Enviar 1 pista por jugador para pasar a VOTE
  for (const p of players) {
    eng.handleAction(p.id, { type: 'impostor_clue', word: 'pista extra' });
  }
  assert.equal(eng.getPublicState().phase, 'VOTE');

  // Equipo Rojo vota bien por su impostor; Equipo Verde vota mal por un inocente
  const greenInnocent = players.find(p => p.team === 'VERDE' && p.id !== greenImpostors[0].id);
  for (const p of players) {
    if (p.team === 'ROJO') {
      eng.handleAction(p.id, { type: 'impostor_vote', targetPlayerId: redImpostors[0].id });
    } else {
      eng.handleAction(p.id, { type: 'impostor_vote', targetPlayerId: greenInnocent.id });
    }
  }
  assert.equal(result.winnerTeam, 'ROJO');
  eng.cleanup();
});
