import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';
import { SUPABASE_URL, SUPABASE_KEY } from './supabase-config.js';
const sb = createClient(SUPABASE_URL, SUPABASE_KEY);
const mail = (u) => `${u}@correumagic.app`; // correu intern fictic: l'usuari no el veu mai

function check(u, p) {
  u = (u || '').trim().toLowerCase();
  if (!/^[a-z0-9_]{3,20}$/.test(u)) throw new Error("Nom d'usuari: 3 a 20 caràcters (lletres sense accents, números o _)");
  if (!/^\d{6}$/.test(p || '')) throw new Error('La contrasenya ha de tenir exactament 6 números');
  return u;
}
export async function signUp(u, p) {
  u = check(u, p);
  const { error } = await sb.auth.signUp({ email: mail(u), password: p, options: { data: { username: u } } });
  if (error) throw new Error(/already|registered|database error/i.test(error.message) ? "Aquest nom d'usuari ja està ocupat" : 'No s\'ha pogut crear el compte: ' + error.message);
}
export async function signIn(u, p) {
  u = check(u, p);
  const { error } = await sb.auth.signInWithPassword({ email: mail(u), password: p });
  if (error) throw new Error("Nom d'usuari o contrasenya incorrectes");
}
export const signOut = () => sb.auth.signOut();
export async function getSession() { return (await sb.auth.getSession()).data.session; }

async function rpc(name, args) {
  const { data, error } = await sb.rpc(name, args);
  if (error) throw new Error(error.message);
  return data;
}
async function sel(table, q = (x) => x) {
  const { data, error } = await q(sb.from(table).select('*'));
  if (error) throw new Error(error.message);
  return data;
}
export const loadProfile = async () => (await sel('profiles'))[0];  // RLS: només el teu
export const loadCollection = () => sel('collection', (q) => q.order('card_id'));
export const loadPacks = async () => (await sel('user_packs')).reduce((n, r) => n + r.qty, 0);
export const startMatch = () => rpc('start_match');
export const finishMatch = (id, won) => rpc('finish_match', { p_id: id, p_won: won });
export const buyPack = (type = 'basic') => rpc('buy_pack', { p_type: type });
export const openPack = (type = 'basic') => rpc('open_pack', { p_type: type });
export const saveDeck = (name, cards) => rpc('save_deck', { p_name: name, p_cards: cards });
