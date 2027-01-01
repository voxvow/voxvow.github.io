// Real OIDC Authorization Code + PKCE for static sites (public client, no secret).
// Works with Microsoft Entra External ID, Auth0, Keycloak and any OIDC provider.
// The redirect URI MUST be registered as platform type "Single-page application",
// otherwise the token endpoint refuses cross-origin redemption.
// DISPLAY ONLY: id_token is decoded client-side to show who signed in. It is NOT
// authorization — never protect sensitive data with it. That needs a server.
const KEY='voxvow.oidc.v1';
export function isEnabled(c){
  return !!(c && c.enabled===true && typeof c.authority==='string' && /^https:\/\//.test(c.authority)
    && typeof c.clientId==='string' && c.clientId.length>8
    && typeof c.redirectUri==='string' && /^https:\/\//.test(c.redirectUri));
}
export function b64url(bytes){
  let s=''; for (const b of bytes) s+=String.fromCharCode(b);
  return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
export function randomString(len=64){
  const a=new Uint8Array(len); globalThis.crypto.getRandomValues(a);
  return b64url(a).slice(0,len);
}
export async function pkceChallenge(verifier){
  const d=await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return b64url(new Uint8Array(d));
}
export function endpoints(authority){
  const base=String(authority).replace(/\/+$/,'');
  return { authorize:`${base}/oauth2/v2.0/authorize`, token:`${base}/oauth2/v2.0/token`, logout:`${base}/oauth2/v2.0/logout` };
}
export function buildAuthorizeUrl({ authority, clientId, redirectUri, state, nonce, challenge, scope='openid profile email', mode='signin' }){
  const u=new URL(endpoints(authority).authorize);
  u.searchParams.set('client_id',clientId);
  u.searchParams.set('response_type','code');
  u.searchParams.set('redirect_uri',redirectUri);
  u.searchParams.set('response_mode','query');
  u.searchParams.set('scope',scope);
  u.searchParams.set('state',state);
  u.searchParams.set('nonce',nonce);
  u.searchParams.set('code_challenge',challenge);
  u.searchParams.set('code_challenge_method','S256');
  if (mode==='signup') u.searchParams.set('prompt','create');
  return u.toString();
}
export function parseAuthResponse(search){
  const p=new URLSearchParams(String(search||'').replace(/^\?/,''));
  return { code:p.get('code'), state:p.get('state'), error:p.get('error'), description:p.get('error_description') };
}
export function decodeIdTokenPayload(jwt){
  try{
    const part=String(jwt||'').split('.')[1];
    if (!part) return null;
    const json=atob(part.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(part.length/4)*4,'='));
    return JSON.parse(json);
  }catch{ return null; }
}
export function identityOf(payload, now=Date.now()){
  if (!payload) return null;
  if (payload.exp && payload.exp*1000 < now) return null;
  return { name: payload.name || payload.preferred_username || payload.email || 'Signed in',
           email: payload.email || payload.preferred_username || '', sub: payload.sub || '', exp: payload.exp || 0 };
}
export function createOidc({ config, win=globalThis.window, fetchImpl=globalThis.fetch } = {}){
  const store = win?.sessionStorage;
  const enabled = isEnabled(config);
  return {
    enabled,
    currentUser(){
      if (!enabled || !store) return null;
      try{ return identityOf(decodeIdTokenPayload(JSON.parse(store.getItem(KEY)||'{}').idToken)); }catch{ return null; }
    },
    async begin(mode='signin'){
      if (!enabled || !win) return false;
      const verifier=randomString(64), state=randomString(32), nonce=randomString(32);
      store.setItem(KEY+'.pending', JSON.stringify({ verifier, state, nonce }));
      win.location.assign(buildAuthorizeUrl({ ...config, state, nonce, challenge: await pkceChallenge(verifier), mode }));
      return true;
    },
    async complete(){
      if (!enabled || !win || !store) return null;
      const got=parseAuthResponse(win.location.search);
      if (!got.code && !got.error) return null;
      const pending=JSON.parse(store.getItem(KEY+'.pending')||'null');
      store.removeItem(KEY+'.pending');
      const clean=config.redirectUri.split('?')[0];
      win.history.replaceState({},'',clean);
      if (got.error) throw new Error(got.description||got.error);
      if (!pending || got.state!==pending.state) throw new Error('Sign-in state mismatch — please try again.');
      const body=new URLSearchParams({ client_id:config.clientId, grant_type:'authorization_code', code:got.code,
        redirect_uri:config.redirectUri, code_verifier:pending.verifier, scope:config.scope||'openid profile email' });
      const res=await fetchImpl(endpoints(config.authority).token,{ method:'POST',
        headers:{ 'content-type':'application/x-www-form-urlencoded' }, body });
      const json=await res.json().catch(()=>({}));
      if (!res.ok) throw new Error(json.error_description||json.error||`Token exchange failed (${res.status})`);
      store.setItem(KEY, JSON.stringify({ idToken:json.id_token||'', at:Date.now() }));
      return this.currentUser();
    },
    signOut(){
      if (!store) return;
      store.removeItem(KEY); store.removeItem(KEY+'.pending');
      if (enabled && win) win.location.assign(config.redirectUri.split('?')[0]);
    },
  };
}
