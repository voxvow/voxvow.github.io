// Origin-scoped key/result storage. Keys never appear in results, logs, or URLs.
const P = 'voxvow.providers.v1';
export class MemoryStorage {
  constructor(){ this.m = new Map(); }
  get length(){ return this.m.size; }
  key(i){ return [...this.m.keys()][i] ?? null; }
  getItem(k){ return this.m.has(k) ? this.m.get(k) : null; }
  setItem(k,v){ this.m.set(k, String(v)); }
  removeItem(k){ this.m.delete(k); }
}
export async function fingerprint(key){
  const buf = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(key)));
  return [...new Uint8Array(buf)].map(b=>b.toString(16).padStart(2,'0')).join('');
}
export function redact(text, key){
  const s = String(text ?? '');
  return key ? s.split(String(key)).join('***') : s;
}
function* storeKeys(store){
  if (typeof store.length==='number' && typeof store.key==='function'){
    for (let i=0;i<store.length;i++){ const k=store.key(i); if (k!=null) yield k; }
  }
}
export function createVault({ store } = {}){
  const s = store || new MemoryStorage();
  const keyName = id => `${P}.key.${id}`;
  const resName = (id,fp) => `${P}.res.${id}.${fp}`;
  return {
    saveKey(id,key){ s.setItem(keyName(id), key); },
    loadKey(id){ return s.getItem(keyName(id)); },
    saveSelection(sel){ s.setItem(`${P}.sel`, JSON.stringify(sel)); },
    loadSelection(){ try { return JSON.parse(s.getItem(`${P}.sel`)||'null'); } catch { return null; } },
    saveResult(id,fp,model,result){
      const all = this.loadResults(id,fp); all[model]=result;
      s.setItem(resName(id,fp), JSON.stringify(all));
    },
    loadResults(id,fp){ try { return JSON.parse(s.getItem(resName(id,fp))||'{}'); } catch { return {}; } },
    forget(id){
      for (const k of [...storeKeys(s)]) if (k.startsWith(`${P}.key.${id}`)||k.startsWith(`${P}.res.${id}.`)) s.removeItem(k);
      const sel=this.loadSelection(); if (sel?.provider===id) s.removeItem(`${P}.sel`);
    },
  };
}
