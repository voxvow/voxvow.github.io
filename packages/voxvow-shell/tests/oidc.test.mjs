import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isEnabled, randomString, pkceChallenge, endpoints, buildAuthorizeUrl,
         parseAuthResponse, decodeIdTokenPayload, identityOf, createOidc } from '../oidc.mjs';
const ok={ enabled:true, authority:'https://voxvow.ciamlogin.com/voxvow.onmicrosoft.com',
  clientId:'11111111-2222-3333-4444-555555555555', redirectUri:'https://voxvow.github.io/account/' };
const NOW=1_700_000_000_000;
test('isEnabled requires https authority, real clientId and https redirect', () => {
  assert.equal(isEnabled(ok), true);
  assert.equal(isEnabled({ ...ok, enabled:false }), false);
  assert.equal(isEnabled({ ...ok, authority:'http://x.example' }), false);
  assert.equal(isEnabled({ ...ok, clientId:'short' }), false);
  assert.equal(isEnabled({ ...ok, redirectUri:'http://localhost/x' }), false);
  assert.equal(isEnabled(null), false);
});
test('randomString is url-safe and unique', () => {
  const a=randomString(48), b=randomString(48);
  assert.equal(a.length,48); assert.notEqual(a,b); assert.match(a,/^[A-Za-z0-9_-]+$/);
});
test('pkceChallenge is base64url SHA-256 and deterministic per verifier', async () => {
  const a=await pkceChallenge('verifier-one'), b=await pkceChallenge('verifier-one'), c=await pkceChallenge('verifier-two');
  assert.equal(a,b); assert.notEqual(a,c); assert.match(a,/^[A-Za-z0-9_-]{43}$/);
});
test('endpoints strips trailing slash', () => {
  const e=endpoints(ok.authority+'/');
  assert.ok(e.authorize.endsWith('/oauth2/v2.0/authorize'));
  assert.ok(e.token.endsWith('/oauth2/v2.0/token'));
});
test('authorize URL uses code+PKCE S256 and never a client secret', () => {
  const u=new URL(buildAuthorizeUrl({ ...ok, state:'s', nonce:'n', challenge:'c' }));
  assert.equal(u.searchParams.get('response_type'),'code');
  assert.equal(u.searchParams.get('code_challenge_method'),'S256');
  assert.equal(u.searchParams.get('client_secret'),null);
  assert.equal(u.searchParams.get('prompt'),null);
});
test('signup mode sets prompt=create', () => {
  const u=new URL(buildAuthorizeUrl({ ...ok, state:'s', nonce:'n', challenge:'c', mode:'signup' }));
  assert.equal(u.searchParams.get('prompt'),'create');
});
test('parseAuthResponse reads code, state and errors', () => {
  assert.deepEqual(parseAuthResponse('?code=abc&state=xyz'), { code:'abc', state:'xyz', error:null, description:null });
  assert.equal(parseAuthResponse('?error=access_denied&error_description=No').error,'access_denied');
});
test('decodeIdTokenPayload handles base64url and rejects junk', () => {
  const payload={ sub:'u1', name:'Asha', email:'asha@example.com', exp:Math.floor(NOW/1000)+600 };
  const jwt='h.'+Buffer.from(JSON.stringify(payload)).toString('base64url')+'.s';
  assert.deepEqual(decodeIdTokenPayload(jwt), payload);
  assert.equal(decodeIdTokenPayload('not-a-jwt'), null);
  assert.equal(decodeIdTokenPayload(''), null);
});
test('identityOf prefers name, falls back to email, rejects expired', () => {
  const exp=Math.floor(NOW/1000)+60;
  assert.equal(identityOf({ name:'Asha', exp }, NOW).name,'Asha');
  assert.equal(identityOf({ email:'a@b.co', exp }, NOW).name,'a@b.co');
  assert.equal(identityOf({ name:'Asha', exp:Math.floor(NOW/1000)-1 }, NOW), null);
  assert.equal(identityOf(null, NOW), null);
});
test('disabled client exposes no user and cannot begin', async () => {
  const c=createOidc({ config:{ ...ok, enabled:false } });
  assert.equal(c.enabled,false); assert.equal(c.currentUser(),null);
  assert.equal(await c.begin(), false);
});
test('complete() rejects a state mismatch before any token request', async () => {
  const store=new Map();
  const win={ sessionStorage:{ getItem:k=>store.get(k)??null, setItem:(k,v)=>store.set(k,v), removeItem:k=>store.delete(k) },
    location:{ search:'?code=abc&state=WRONG', assign(){} }, history:{ replaceState(){} } };
  store.set('voxvow.oidc.v1.pending', JSON.stringify({ verifier:'v', state:'RIGHT', nonce:'n' }));
  let called=false;
  const c=createOidc({ config:ok, win, fetchImpl:async()=>{ called=true; return { ok:true, json:async()=>({}) }; } });
  await assert.rejects(c.complete(), /state mismatch/);
  assert.equal(called,false);
});
test('complete() exchanges code with verifier and stores the id token', async () => {
  const store=new Map();
  const win={ sessionStorage:{ getItem:k=>store.get(k)??null, setItem:(k,v)=>store.set(k,v), removeItem:k=>store.delete(k) },
    location:{ search:'?code=abc&state=S', assign(){} }, history:{ replaceState(){} } };
  store.set('voxvow.oidc.v1.pending', JSON.stringify({ verifier:'V', state:'S', nonce:'N' }));
  const payload={ name:'Asha', email:'asha@example.com', exp:Math.floor(Date.now()/1000)+600 };
  const jwt='h.'+Buffer.from(JSON.stringify(payload)).toString('base64url')+'.s';
  let sent=null;
  const c=createOidc({ config:ok, win, fetchImpl:async(url,init)=>{ sent={ url, body:init.body.toString() };
    return { ok:true, status:200, json:async()=>({ id_token:jwt }) }; } });
  const user=await c.complete();
  assert.equal(user.name,'Asha');
  assert.ok(sent.url.endsWith('/oauth2/v2.0/token'));
  assert.ok(sent.body.includes('code_verifier=V'));
  assert.ok(!sent.body.includes('client_secret'));
});
