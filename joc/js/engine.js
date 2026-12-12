import { CONFIG } from './config.js';
import { CARDS } from './cards.js';

const other = (p) => 1 - p;
export const def = (c) => CARDS[c.cardId];
export function shuffle(a, rng = Math.random) {
  a = [...a];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const silenced = (c) => !!c.silenced;
const has = (c, k) => def(c).passive === k && !silenced(c);
export const isGuardian = (c) => has(c, 'guardian');
const log = (s, t) => { s.log.push(t); if (s.log.length > 60) s.log.shift(); };

export function createGame(deckA, deckB, rng = Math.random) {
  let uid = 0;
  const mk = (id) => ({ uid: ++uid, cardId: id });
  const mkP = (ids) => {
    const deck = shuffle(ids.map(mk), rng);
    return { life: CONFIG.startLife, maxMana: 0, mana: 0, deck, hand: deck.splice(0, CONFIG.startHand), board: [], discard: [] };
  };
  const s = { players: [mkP(deckA), mkP(deckB)], turn: 0, turnCount: 0, winner: null, log: [], rng };
  startTurn(s);
  return s;
}

function draw(s, pi, n) {
  const p = s.players[pi];
  for (let i = 0; i < n && p.deck.length; i++) p.hand.push(p.deck.shift());
}
function checkWin(s) {
  s.players.forEach((p, i) => { if (p.life <= 0 && s.winner === null) s.winner = other(i); });
}
const ownerOf = (s, c) => s.players.findIndex((p) => p.board.includes(c));

export function startTurn(s) {
  if (s.winner !== null) return;
  const p = s.players[s.turn];
  s.turnCount++;
  p.board.forEach((c) => { c.exhausted = false; c.fresh = false; });      // 1. recuperar
  p.maxMana = Math.min(CONFIG.maxManaCap, p.maxMana + 1);                   // 2. mana màx
  p.mana = p.maxMana;                                                       // 3. recuperar mana
  draw(s, s.turn, CONFIG.drawPerTurn);                                      // 4. robar
  log(s, `Torn ${s.turnCount}: jugador ${s.turn === 0 ? 'humà' : 'IA'}`);
}
export function endTurn(s, pi) {
  assertTurn(s, pi);
  s.players[pi].board.forEach((c) => { c.silenced = false; });
  s.turn = other(pi);
  startTurn(s);
}
export function surrender(s, pi) { if (s.winner === null) { s.winner = other(pi); log(s, 'Rendició'); } }
function assertTurn(s, pi) {
  if (s.winner !== null) throw new Error('Partida acabada');
  if (s.turn !== pi) throw new Error('No és el teu torn');
}

// ---- Objectius d'efectes ----
export function effectTargets(s, pi, card) {
  const eff = def(card).onEnter;
  if (!eff) return null;
  const en = s.players[other(pi)].board;
  if (eff.type === 'damage' && eff.target === 'enemy') return en.map((c) => c.uid);
  if (eff.type === 'heal') return s.players[pi].board.filter((c) => c !== card).map((c) => c.uid);
  if (eff.type === 'bounce') return en.filter((c) => eff.maxAttack === undefined || def(c).attack <= eff.maxAttack).map((c) => c.uid);
  if (eff.type === 'silence') return en.map((c) => c.uid);
  return null; // sense objectiu triat
}
export function getPlayInfo(s, pi, handIdx) {
  const p = s.players[pi], c = p.hand[handIdx];
  if (!c) return { ok: false, reason: 'Carta inexistent' };
  const d = def(c);
  if (s.winner !== null || s.turn !== pi) return { ok: false, reason: 'No és el teu torn' };
  if (d.cost > p.mana) return { ok: false, reason: 'Mana insuficient' };
  if (d.type === 'char' && p.board.length >= CONFIG.boardLimit) return { ok: false, reason: 'Tauler ple' };
  return { ok: true, targets: effectTargets(s, pi, c) };
}

export function playCard(s, pi, handIdx, targetUid = null) {
  assertTurn(s, pi);
  const info = getPlayInfo(s, pi, handIdx);
  if (!info.ok) throw new Error(info.reason);
  if (info.targets && info.targets.length && !info.targets.includes(targetUid)) throw new Error('Cal triar un objectiu vàlid');
  const p = s.players[pi], c = p.hand.splice(handIdx, 1)[0], d = def(c);
  p.mana -= d.cost;
  log(s, `${pi ? 'IA' : 'Tu'} jugues ${d.name}`);
  if (d.type === 'char') {
    c.health = d.health; c.exhausted = false; c.fresh = true; c.silenced = false;
    c.shield = d.passive === 'shield';
    p.board.push(c);
  }
  runEnter(s, pi, c, info.targets, targetUid);
  if (d.type === 'action') p.discard.push(c);
  checkWin(s);
}

function runEnter(s, pi, c, targets, targetUid) {
  const eff = def(c).onEnter;
  if (!eff) return;
  const me = s.players[pi], en = s.players[other(pi)];
  const find = () => en.board.find((x) => x.uid === targetUid) || me.board.find((x) => x.uid === targetUid);
  switch (eff.type) {
    case 'draw': draw(s, pi, eff.n); break;
    case 'damage':
      if (eff.target === 'allEnemies') [...en.board].forEach((x) => hit(s, x, eff.n));
      else if (eff.target === 'randomEnemy') { if (en.board.length) hit(s, en.board[Math.floor(s.rng() * en.board.length)], eff.n); }
      else if (targets && targets.length) hit(s, find(), eff.n);
      break;
    case 'heal': { const t = targets && targets.length && find(); if (t) t.health = Math.min(def(t).health, t.health + eff.n); break; }
    case 'bounce': { const t = targets && targets.length && find(); if (t) bounce(s, t); break; }
    case 'silence': { const t = targets && targets.length && find(); if (t) t.silenced = true; break; }
  }
}
function bounce(s, c) {
  const o = ownerOf(s, c), p = s.players[o];
  p.board.splice(p.board.indexOf(c), 1);
  p.hand.push({ uid: c.uid, cardId: c.cardId }); // es reinicia: vida, escut, estats
  log(s, `${def(c).name} torna a la mà`);
}
// Dany. asDefender: l'escut d'Harry només funciona si és atacat.
function hit(s, c, n, asDefender = false) {
  if (!c || n <= 0) return;
  if (asDefender && c.shield && !silenced(c)) { c.shield = false; log(s, `${def(c).name} resisteix l'atac`); return; }
  c.health -= n;
  if (c.health <= 0) {
    const o = ownerOf(s, c);
    if (o >= 0) { const p = s.players[o]; p.board.splice(p.board.indexOf(c), 1); p.discard.push(c); log(s, `${def(c).name} és eliminat`); }
  }
}

// ---- Combat ----
export const canAttack = (c) => !c.exhausted && !c.fresh;
export function attackTargets(s, pi) {
  const en = s.players[other(pi)].board, g = en.filter(isGuardian);
  return { chars: (g.length ? g : en).map((c) => c.uid), player: true };
}
export function attack(s, pi, attackerUid, target /* uid | 'player' */) {
  assertTurn(s, pi);
  const me = s.players[pi], en = s.players[other(pi)];
  const a = me.board.find((c) => c.uid === attackerUid);
  if (!a) throw new Error('Atacant invàlid');
  if (!canAttack(a)) throw new Error('Aquest personatge no pot atacar');
  const ok = attackTargets(s, pi);
  const dmg = def(a).attack + (has(a, 'bonusAttack') ? 1 : 0);
  a.exhausted = true;
  if (target === 'player') {
    en.life -= dmg; log(s, `${def(a).name} ataca directament (${dmg})`);
  } else {
    if (!ok.chars.includes(target)) throw new Error('Objectiu il·legal (Guardià?)');
    const t = en.board.find((c) => c.uid === target);
    const back = def(t).attack;
    hit(s, t, dmg, true); hit(s, a, back); // dany simultani
    log(s, `${def(a).name} lluita contra ${def(t).name}`);
  }
  checkWin(s);
}
