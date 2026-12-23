// Logique de synchro, indépendante de Firebase.
// app: {get():string, set(string), isDefault():bool} ; remote: {read(uid), write(uid,data,revAttendue)->rev, lève {code:'conflit'}}
export function createSync({ app, remote, store, ui, delay = 1500 }) {
  const META = 'suivi-epargne-cloud';
  let user = null, n = 0, timer = null, running = null, again = false, conflit = null;
  const meta = () => { try { return JSON.parse(store.getItem(META)) || {} } catch (e) { return {} } };
  const setMeta = m => store.setItem(META, JSON.stringify(m));
  const lie = () => meta().uid === user;

  const adopte = r => { store.setItem('suivi-epargne-avant-synchro', app.get()); app.set(r.data); setMeta({ uid: user, rev: r.rev, dirty: false }) };
  async function pousse(rev) {
    const u = user, v = n;
    const nrev = await remote.write(u, app.get(), rev);
    if (user !== u) return;
    setMeta({ uid: u, rev: nrev, dirty: n !== v });
    if (n !== v) again = true;
  }
  async function passe() {
    const u = user, v = n;
    ui('sync');
    const r = await remote.read(u);
    if (user !== u) return;
    const m = meta(), dirty = m.dirty || n !== v;
    if (!r) await pousse(null);
    else if (lie() && r.rev === m.rev) { if (dirty) await pousse(r.rev) }
    else if (r.data === app.get()) setMeta({ uid: u, rev: r.rev, dirty: false });
    else if (lie() ? !dirty : app.isDefault()) adopte(r);
    else { conflit = r; ui('conflit', r); return }
    if (user === u) ui('ok');
  }
  function sync() {
    if (!user || conflit) return Promise.resolve();
    if (running) { again = true; return running }
    clearTimeout(timer);
    return running = (async () => {
      do {
        again = false;
        try { await passe() }
        catch (e) { if (e && e.code === 'conflit') again = true; else if (user) ui('erreur', e) }
      } while (again && user && !conflit);
    })().finally(() => { running = null });
  }
  return {
    sync,
    async setUser(uid) {
      if (running) { user = null; await running }
      user = uid; conflit = null; clearTimeout(timer);
      return uid ? sync() : undefined;
    },
    modifie() {
      n++;
      const m = meta(); if (m.uid) setMeta({ ...m, dirty: true });
      if (!user || conflit) return;
      clearTimeout(timer); timer = setTimeout(sync, delay);
    },
    async choisir(enLigne) {
      if (!conflit) return;
      const r = conflit; conflit = null;
      if (enLigne) { adopte(r); ui('ok') }
      else { setMeta({ uid: user, rev: r.rev, dirty: true }); await sync() }
    }
  };
}
