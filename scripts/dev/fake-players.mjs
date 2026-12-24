/**
 * Simulierte Teilnehmende für visuelle Host-Tests (nur Entwicklung).
 *
 *   node scripts/dev/fake-players.mjs <CODE> [anzahl=6] [server=http://localhost:3001] [abstandMs=900]
 *
 * Tritt der Session nacheinander bei (Abstand in ms → Figuren „ploppen“ einzeln auf) und
 * beantwortet Quiz/Thesen automatisch mit zufälligen Werten. Läuft, bis die Session endet
 * oder der Prozess beendet wird.
 */
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(path.join(path.dirname(fileURLToPath(import.meta.url)), '../../apps/web/package.json'));
const { io } = require('socket.io-client');

const [, , code, countRaw = '6', server = 'http://localhost:3001', gapRaw = '900'] = process.argv;
if (!code) {
  console.error('Aufruf: node scripts/dev/fake-players.mjs <CODE> [anzahl] [server] [abstandMs]');
  process.exit(1);
}
const NAMES = ['Anna', 'Ben', 'Cem', 'Dana', 'Emil', 'Fatma', 'Gregor', 'Hanna', 'Ilias', 'Jule', 'Kofi', 'Lea', 'Mats', 'Nora', 'Ole', 'Paula', 'Quentin', 'Rana', 'Sven', 'Tara'];
const count = Math.max(1, Math.min(40, Number(countRaw) || 6));
const gap = Math.max(0, Number(gapRaw) || 0);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sockets = [];

function attach(socket, nickname) {
  const answered = new Set();
  socket.on('session:state', (s) => {
    const p = s.phase;
    const key = JSON.stringify(p);
    if (answered.has(key)) return;
    if (p.type === 'thesis') {
      answered.add(key);
      const values = [2, 1, 0, -1, -2];
      setTimeout(() => socket.emit('player:answer', { thesisId: p.thesisId, round: p.round, value: values[Math.floor(Math.random() * values.length)] }, () => {}), 300 + Math.random() * 1500);
    } else if (p.type === 'quiz') {
      answered.add(key);
      setTimeout(() => socket.emit('player:quizAnswer', { quizId: p.quizId, choice: Math.floor(Math.random() * 3), estimate: Math.round(Math.random() * 100) }, () => {}), 300 + Math.random() * 1500);
    } else if (p.type === 'ended') {
      socket.close();
    }
  });
  socket.on('session:ended', () => socket.close());
  socket.on('player:kicked', () => {
    console.log(`${nickname} wurde entfernt`);
    socket.close();
  });
}

for (let i = 0; i < count; i++) {
  const nickname = NAMES[i % NAMES.length] + (i >= NAMES.length ? ` ${Math.floor(i / NAMES.length) + 1}` : '');
  const socket = io(server, { transports: ['websocket'] });
  sockets.push(socket);
  attach(socket, nickname);
  await new Promise((resolve) => socket.on('connect', resolve));
  socket.emit('player:join', { code: code.toUpperCase(), nickname }, (res) => {
    console.log(res?.ok ? `${nickname} beigetreten` : `${nickname}: ${res?.error}`);
  });
  if (gap) await sleep(gap);
}
console.log('Alle beigetreten – Strg+C zum Beenden.');
process.on('SIGINT', () => {
  for (const s of sockets) s.close();
  process.exit(0);
});
