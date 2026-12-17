const test = require('node:test');
const assert = require('node:assert/strict');
const { AIJudge, GAME_CATALOG } = require('../../lib/arena/aiJudge');
const { TRIVIA_NINO, TRIVIA_ADULTO } = require('../../lib/arena/contentBank');
const { getAgeGroup } = require('../../lib/arena/networkHelper');

test('Catalog has all 16 minigames (12 1v1 + 4 group)', () => {
  assert.equal(GAME_CATALOG.length, 16);
  assert.equal(GAME_CATALOG.filter(g => g.mode === '1v1').length, 12);
  assert.equal(GAME_CATALOG.filter(g => g.mode === 'group').length, 4);
});

test('Age classification splits <= 12 as nino and > 12 as adulto', () => {
  assert.equal(getAgeGroup(8), 'nino');
  assert.equal(getAgeGroup(12), 'nino');
  assert.equal(getAgeGroup(13), 'adulto');
  assert.equal(getAgeGroup(35), 'adulto');
});

test('Trivia banks contain zero math questions and valid 4-option structure', () => {
  const mathRe = /(\d+\s*[\+\-\*\/×÷]\s*\d+|cu[aá]nto es \d+|ra[ií]z cuadrada|multiplicar|ecuaci[oó]n)/i;
  for (const item of [...TRIVIA_NINO, ...TRIVIA_ADULTO]) {
    assert.equal(item.options.length, 4);
    assert.ok(item.answerIndex >= 0 && item.answerIndex < 4);
    assert.equal(mathRe.test(item.q), false, `Math detected in: ${item.q}`);
  }
});

test('Shared trivia selects nino difficulty when child vs adult duel occurs', () => {
  const judge = new AIJudge({ useOllama: false });
  const shared = judge.getSharedTrivia([
    { id: 'p1', age: 9, ageGroup: 'nino' },
    { id: 'p2', age: 30, ageGroup: 'adulto' }
  ]);
  assert.equal(shared.difficulty, 'nino');

  const adultOnly = judge.getSharedTrivia([
    { id: 'p2', age: 30, ageGroup: 'adulto' },
    { id: 'p3', age: 25, ageGroup: 'adulto' }
  ]);
  assert.equal(adultOnly.difficulty, 'adulto');
});

test('AIJudge enforces minPlayers for group games (impostor >= 6, chick-balloon >= 4)', () => {
  const judge = new AIJudge({ useOllama: false });
  for (let i = 1; i <= 20; i++) {
    const g2 = judge.pickNextGame({ playerCount: 2, roundNumber: i, preferMode: 'group' });
    assert.equal(g2.id, 'tug-of-war');
  }

  judge.reset();
  const seen4 = new Set();
  for (let i = 1; i <= 15; i++) {
    const g4 = judge.pickNextGame({ playerCount: 4, roundNumber: i, preferMode: 'group' });
    seen4.add(g4.id);
    assert.notEqual(g4.id, 'impostor');
  }
  assert.ok(seen4.has('chick-balloon'));
  assert.ok(seen4.has('time-bomb'));
});

test('AIJudge rotates 1v1 players fairly before repeating', () => {
  const judge = new AIJudge({ useOllama: false });
  const players = [
    { id: 'r1', team: 'ROJO' },
    { id: 'r2', team: 'ROJO' },
    { id: 'g1', team: 'VERDE' },
    { id: 'g2', team: 'VERDE' }
  ];
  const pair1 = judge.pickFairPair(players);
  const pair2 = judge.pickFairPair(players);
  assert.notEqual(pair1.red.id, pair2.red.id);
  assert.notEqual(pair1.green.id, pair2.green.id);
});

test('Vocab validator accepts valid Spanish animals/frutas and enforces requiredLetter', () => {
  const judge = new AIJudge({ useOllama: false });
  assert.equal(judge.validateVocabWord('León', 'animales').valid, true);
  assert.equal(judge.validateVocabWord('manzanas', 'frutas', 'M').valid, true);
  assert.equal(judge.validateVocabWord('banana', 'frutas', 'M').valid, false);
  assert.equal(judge.validateVocabWord('xyz123', 'animales').valid, false);
});
