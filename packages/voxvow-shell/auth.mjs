// Demo-only accounts for the static shell. NOT real security.
// Salted SHA-256 (WebCrypto); never plaintext; nothing sensitive is stored behind it.
const P = 'voxvow.shell.v1';
export class MemoryStorage {
  constructor(){ this.m = new Map(); }
  get length(){ return this.m.size; }
  key(i){ return [...this.m.keys()][i] ?? null; }
  getItem(k){ return this.m.has(k) ? this.m.get(k) : null; }
  setItem(k,v){ this.m.set(k, String(v)); }
  removeItem(k){ this.m.delete(k); }
}
export function validateUsername(u){ return typeof u==='string' && /^[a-z0-9_.-]{3,32}$/.test(u); }
export function validatePassword(p){ return typeof p==='string' && p.length>=10 && /[a-z]/i.test(p) && /\d/.test(p); }
export function randomSalt(){
  const b = new Uint8Array(16); globalThis.crypto.getRandomValues(b);
  return [...b].map(x=>x.toString(16).padStart(2,'0')).join('');
}
export async function hashPassword(password, salt){
  const buf = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}:${password}`));
  return [...new Uint8Array(buf)].map(x=>x.toString(16).padStart(2,'0')).join('');
}
function err(code){ const e=new Error(code); e.code=code; return e; }
export function createAuth({ store, sessionStore, now=()=>Date.now(), ttlMs=8*3600*1000 } = {}){
  const s = store || new MemoryStorage();
  const ss = sessionStore || new MemoryStorage();
  const UK = P+'.users', SK = P+'.session';
  const loadUsers = ()=>{ try{ return JSON.parse(s.getItem(UK)||'{}'); }catch{ return {}; } };
  const saveUsers = (u)=> s.setItem(UK, JSON.stringify(u));
  return {
    async register(username, password){
      if (!validateUsername(username)) throw err('invalid-username');
      if (!validatePassword(password)) throw err('invalid-password');
      const users = loadUsers();
      if (users[username]) throw err('exists');
      const salt = randomSalt();
      users[username] = { salt, hash: await hashPassword(password, salt), created: now() };
      saveUsers(users);
      return { username };
    },
    async login(username, password){
      const users = loadUsers(); const u = users[username];
      if (!u) throw err('bad-credentials');
      const h = await hashPassword(password, u.salt);
      if (h !== u.hash) throw err('bad-credentials');
      ss.setItem(SK, JSON.stringify({ user: username, at: now() }));
      return { username };
    },
    logout(){ ss.removeItem(SK); },
    currentUser(){
      try {
        const sess = JSON.parse(ss.getItem(SK)||'null');
        if (!sess) return null;
        if (now() - sess.at > ttlMs){ ss.removeItem(SK); return null; }
        return sess.user;
      } catch { return null; }
    },
    async changePassword(username, oldPass, newPass){
      const users = loadUsers(); const u = users[username];
      if (!u) throw err('not-found');
      if (await hashPassword(oldPass, u.salt) !== u.hash) throw err('bad-credentials');
      if (!validatePassword(newPass)) throw err('invalid-password');
      const salt = randomSalt();
      users[username] = { salt, hash: await hashPassword(newPass, salt), created: u.created };
      saveUsers(users);
    },
    forget(username){
      const users = loadUsers(); delete users[username]; saveUsers(users);
      const cur = this.currentUser(); if (cur === username) ss.removeItem(SK);
    },
  };
}
