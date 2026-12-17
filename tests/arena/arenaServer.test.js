const test = require('node:test');
const assert = require('node:assert/strict');
const { ArenaManager } = require('../../lib/arena/arenaServer');

test('ArenaManager requires even player count to divide teams and assigns ROJO/VERDE QR codes', () => {
  const arena = new ArenaManager({ port: 3000, useOllama: false });
  arena.addOrReconnectPlayer({ name: 'Ana', age: 10 });
  assert.ok(arena.divideTeams().error);

  arena.addOrReconnectPlayer({ name: 'Luis', age: 28 });
  arena.addOrReconnectPlayer({ name: 'Sofi', age: 8 });
  arena.addOrReconnectPlayer({ name: 'Carlos', age: 31 });

  const div = arena.divideTeams();
  assert.equal(div.ok, true);
  assert.equal(arena.phase, 'TEAM_ASSIGNMENT');

  const reds = arena.players.filter(p => p.team === 'ROJO');
  const greens = arena.players.filter(p => p.team === 'VERDE');
  assert.equal(reds.length, 2);
  assert.equal(greens.length, 2);
  assert.deepEqual(reds.map(p => p.qrCode).sort(), ['DEXTER:ROJO:1', 'DEXTER:ROJO:2']);
  assert.deepEqual(greens.map(p => p.qrCode).sort(), ['DEXTER:VERDE:1', 'DEXTER:VERDE:2']);
});

test('ArenaManager reconnects player mid-game via token preserving team and qrCode', () => {
  const arena = new ArenaManager({ port: 3000, useOllama: false });
  const p1 = arena.addOrReconnectPlayer({ name: 'Ana', age: 10 });
  arena.addOrReconnectPlayer({ name: 'Luis', age: 28 });
  arena.divideTeams();

  const teamBefore = p1.team;
  const qrBefore = p1.qrCode;

  // Nuevo jugador sin token es rechazado fuera de LOBBY
  const rejected = arena.addOrReconnectPlayer({ name: 'Intruso', age: 22 });
  assert.ok(rejected.error);

  // Reconexión con token restaura al mismo jugador
  const restored = arena.addOrReconnectPlayer({ token: p1.token });
  assert.equal(restored.id, p1.id);
  assert.equal(restored.team, teamBefore);
  assert.equal(restored.qrCode, qrBefore);
});
