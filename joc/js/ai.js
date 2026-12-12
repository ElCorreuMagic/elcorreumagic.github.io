// IA: només mira la seva mà, els dos taulers (públics) i la mida de la mà rival.
import { CONFIG } from './config.js';
import { def, getPlayInfo, canAttack, attackTargets, isGuardian } from './engine.js';

function pickTarget(s, pi, card, targets) {
  const eff = def(card).onEnter, all = [...s.players[0].board, ...s.players[1].board];
  const cs = targets.map((u) => all.find((c) => c.uid === u));
  const by = (f) => cs.reduce((b, c) => (f(c) > f(b) ? c : b));
  if (eff.type === 'heal') return by((c) => def(c).health - c.health).uid;
  if (eff.type === 'damage') return by((c) => (c.health <= eff.n ? 100 : 0) + def(c).attack).uid;
  if (eff.type === 'silence') return by((c) => (isGuardian(c) ? 50 : 0) + def(c).attack).uid;
  return by((c) => def(c).cost).uid; // bounce
}

export function aiNextAction(s, pi) {
  const me = s.players[pi], en = s.players[1 - pi];
  // 1) Jugar la millor carta possible
  let best = null;
  me.hand.forEach((c, i) => {
    const info = getPlayInfo(s, pi, i);
    if (!info.ok) return;
    const d = def(c), eff = d.onEnter;
    let score = d.cost;
    if (info.targets && !info.targets.length) score -= 3;                 // efecte sense objectiu
    if (eff && eff.type === 'heal' && me.board.every((x) => x.health === def(x).health)) score -= 3;
    if (eff && eff.type === 'draw' && me.hand.length > 6) score -= 3;
    if (eff && eff.type === 'damage' && eff.target === 'allEnemies') score += en.board.length * 1.5;
    if (!best || score > best.score) best = { score, i, info, c };
  });
  if (best && best.score > -2) {
    const t = best.info.targets && best.info.targets.length ? pickTarget(s, pi, best.c, best.info.targets) : null;
    return { type: 'play', handIdx: best.i, target: t };
  }
  // 2) Atacar
  const ready = me.board.filter(canAttack).sort((a, b) => def(b).attack - def(a).attack);
  if (ready.length) {
    const a = ready[0], ad = def(a), opts = attackTargets(s, pi);
    const dmg = ad.attack + (ad.passive === 'bonusAttack' && !a.silenced ? 1 : 0);
    let top = { score: dmg + (dmg >= en.life ? 1000 : 0), target: 'player' };
    for (const u of opts.chars) {
      const t = en.board.find((c) => c.uid === u), td = def(t);
      const shielded = t.shield && !t.silenced;
      const kills = !shielded && dmg >= t.health;
      const dies = td.attack >= a.health && !(ad.passive === 'shield' && a.shield);
      const score = (kills ? td.cost * 2 + td.attack : 0) - (dies ? ad.cost * 2 : 0) + (isGuardian(t) ? 2 : 0) - 1;
      if (score > top.score) top = { score, target: u };
    }
    return { type: 'attack', uid: a.uid, target: top.target };
  }
  return { type: 'end' };
}
