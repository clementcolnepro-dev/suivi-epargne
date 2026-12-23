import test from 'node:test'; import assert from 'node:assert/strict'; import { createSync } from './sync.js';
const tick = ms => new Promise(r => setTimeout(r, ms));
function cloud() { const c = { doc: null, off: false, writes: 0,
  async read() { await tick(2); if (c.off) throw new Error('réseau'); return c.doc && { ...c.doc } },
  async write(u, data, rev) { await tick(5); if (c.off) throw new Error('réseau'); if ((c.doc ? c.doc.rev : null) !== rev) throw Object.assign(new Error(), { code: 'conflit' }); c.writes++; c.doc = { data, rev: (rev || 0) + 1 }; return c.doc.rev } }; return c }
function tel(c, d = 'def') { const m = new Map(), t = { d, e: [] };
  t.s = createSync({ delay: 1, remote: c, store: { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }, ui: e => t.e.push(e), app: { get: () => t.d, set: x => { t.d = x }, isDefault: () => t.d === 'def' } });
  t.edit = x => { t.d = x; t.s.modifie() }; return t }
test('premier envoi puis nouvel appareil', async () => { const c = cloud(), a = tel(c, 'A'), b = tel(c); await a.s.setUser('u'); assert.equal(c.doc.data, 'A'); await b.s.setUser('u'); assert.equal(b.d, 'A') });
test('modification propagée', async () => { const c = cloud(), a = tel(c, 'A'), b = tel(c); await a.s.setUser('u'); await b.s.setUser('u'); a.edit('A2'); await tick(40); await b.s.sync(); assert.equal(b.d, 'A2') });
test('frappe pendant un envoi', async () => { const c = cloud(), a = tel(c, 'A'); const p = a.s.setUser('u'); await tick(4); a.edit('A2'); await p; await tick(40); assert.equal(c.doc.data, 'A2') });
test('hors ligne puis retour', async () => { const c = cloud(), a = tel(c, 'A'); await a.s.setUser('u'); c.off = true; a.edit('A2'); await tick(30); assert.equal(a.e.at(-1), 'erreur'); c.off = false; await a.s.sync(); assert.equal(c.doc.data, 'A2') });
for (const [l, v] of [[true, 'A'], [false, 'B']]) test('conflit, garder ' + v, async () => { const c = cloud(), a = tel(c, 'A'), b = tel(c, 'B'); await a.s.setUser('u'); await b.s.setUser('u'); assert.equal(b.e.at(-1), 'conflit'); assert.equal(c.doc.data, 'A'); assert.equal(b.d, 'B'); await b.s.choisir(l); assert.equal(b.d, v); assert.equal(c.doc.data, v) });
test('modifs des deux côtés', async () => { const c = cloud(), a = tel(c, 'A'), b = tel(c); await a.s.setUser('u'); await b.s.setUser('u'); a.edit('A2'); await tick(40); b.edit('B2'); await tick(40); assert.equal(b.e.at(-1), 'conflit'); assert.equal(c.doc.data, 'A2') });
test('déconnecté : aucun envoi, puis repris', async () => { const c = cloud(), a = tel(c, 'A'); await a.s.setUser('u'); await a.s.setUser(null); a.edit('A2'); await tick(30); assert.equal(c.doc.data, 'A'); await a.s.setUser('u'); assert.equal(c.doc.data, 'A2') });
