import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PROVIDERS, PROVIDER_ORDER, isChatModelId, resolveBase, authHeaders, modelsRequest, chatOk,
         isFree, isValidDescriptor, DEFAULT_SILENT_TESTS } from '../providers.mjs';
import { MemoryStorage, createVault, fingerprint, redact } from '../vault.mjs';
import { listModels, createTester, classifyError } from '../engine.mjs';
import { filterPanelInputs } from '../ui.mjs';
const NOW = 1_700_000_000_000;
const now = () => NOW;
const okRes = (json) => ({ ok:true, status:200, json:async()=>json });
const errRes = (status) => ({ ok:false, status, json:async()=>({}) });
const chatJson = { choices:[{ message:{ content:'OK' } }] };
test('NVIDIA first; unique ids; https base URLs except local engines and custom', () => {
  assert.equal(PROVIDER_ORDER[0], 'nvidia');
  assert.equal(new Set(PROVIDER_ORDER).size, PROVIDER_ORDER.length);
  for (const id of PROVIDER_ORDER){
    const p=PROVIDERS[id]; assert.equal(p.id,id);
    if (p.needsBase) assert.equal(p.baseUrl,'');
    else if (p.local) assert.match(p.baseUrl,/^http:\/\/127\.0\.0\.1:\d+\/v1$/);
    else assert.match(p.baseUrl,/^https:\/\//);
  }
});
test('bridge input filter excludes panel inputs (prevents self-fill)', () => {
  const panelEl={ closest:(s)=> s==='.voxvow-providers' ? panelEl : null };
  const plainEl={ closest:()=>null };
  assert.deepEqual(filterPanelInputs([panelEl,plainEl]), [plainEl]);
});
test('google models request never puts the key in the URL', () => {
  const { url, init } = modelsRequest(PROVIDERS.google, { key:'SECRET' });
  assert.ok(!url.includes('SECRET'));
  assert.equal(init.headers['x-goog-api-key'], 'SECRET');
});
test('anthropic headers include browser-access and version', () => {
  const h = authHeaders(PROVIDERS.anthropic, 'K');
  assert.equal(h['anthropic-dangerous-direct-browser-access'], 'true');
  assert.equal(h['anthropic-version'], '2023-06-01');
});
test('chat filter drops embed/rerank/guard/asr, keeps chat ids', () => {
  for (const bad of ['nvidia/nv-embedqa-e5-v5','nvidia/nv-rerankqa-mistral-4b','nvidia/llama-3.1-nemoguard-8b-content-safety','openai/whisper-large-v3'])
    assert.equal(isChatModelId(bad), false, bad);
  assert.equal(isChatModelId('meta/llama-3.1-70b-instruct'), true);
});
test('resolveBase: relay overrides nvidia; trailing slashes stripped; hosted ignores override', () => {
  assert.equal(resolveBase(PROVIDERS.nvidia,'http://127.0.0.1:5555/v1/'), 'http://127.0.0.1:5555/v1');
  assert.equal(resolveBase(PROVIDERS.otari,'http://evil.example'), PROVIDERS.otari.baseUrl);
});
test('custom provider: requires base URL; key optional', () => {
  assert.throws(()=>resolveBase(PROVIDERS.custom, ''), /base URL/);
  assert.equal(resolveBase(PROVIDERS.custom,'http://127.0.0.1:11434/v1/'), 'http://127.0.0.1:11434/v1');
  assert.deepEqual(authHeaders(PROVIDERS.custom, ''), {});
  const { url, init } = modelsRequest(PROVIDERS.custom, { relayUrl:'http://127.0.0.1:11434/v1' });
  assert.equal(url, 'http://127.0.0.1:11434/v1/models');
  assert.equal(init.headers.Authorization, undefined);
});
test('fingerprint stable 64-hex; redact removes key', async () => {
  const a=await fingerprint('K1'), b=await fingerprint('K1'), c=await fingerprint('K2');
  assert.equal(a,b); assert.notEqual(a,c); assert.match(a,/^[0-9a-f]{64}$/);
  assert.equal(redact('auth=K1 tail','K1'), 'auth=*** tail');
});
test('vault: save/load/forget key and fingerprint-scoped results', async () => {
  const store=new MemoryStorage(); const v=createVault({ store });
  v.saveKey('nvidia','K'); assert.equal(v.loadKey('nvidia'),'K');
  const fp=await fingerprint('K');
  v.saveResult('nvidia',fp,'m1',{ ok:true, at:NOW });
  assert.equal(v.loadResults('nvidia',fp).m1.ok, true);
  v.forget('nvidia');
  assert.equal(v.loadKey('nvidia'), null);
  assert.deepEqual(v.loadResults('nvidia',fp), {});
});
test('listModels openai-style: sorted, deduped, chat-flagged', async () => {
  const fetchImpl = async () => okRes({ data:[{ id:'b-chat' },{ id:'a-chat' },{ id:'a-chat' },{ id:'x-embed' }] });
  const out = await listModels(PROVIDERS.otari, { key:'K', fetchImpl });
  assert.deepEqual(out.map(m=>m.id), ['a-chat','b-chat','x-embed']);
  assert.equal(out.find(m=>m.id==='x-embed').chat, false);
});
test('listModels google: filters generateContent, strips models/ prefix', async () => {
  const fetchImpl = async () => okRes({ models:[
    { name:'models/gemini-flash', supportedGenerationMethods:['generateContent'] },
    { name:'models/embed-001', supportedGenerationMethods:['embedContent'] } ] });
  const out = await listModels(PROVIDERS.google, { key:'K', fetchImpl });
  assert.deepEqual(out.map(m=>m.id), ['gemini-flash']);
});
test('listModels errors: 401 -> auth; fetch throw -> cors-or-network', async () => {
  await assert.rejects(listModels(PROVIDERS.otari,{ key:'K', fetchImpl:async()=>errRes(401) }), e=>e.code==='auth');
  await assert.rejects(listModels(PROVIDERS.nvidia,{ key:'K', fetchImpl:async()=>{ throw new Error('Failed to fetch'); } }), e=>e.code==='cors-or-network');
});
test('tester: happy path, budget cap, fresh cache skipped (fixed clock)', async () => {
  const models=['a','b','c','d','e'].map(id=>({ id, chat:true }));
  const t=createTester({ provider:PROVIDERS.nvidia, key:'K', models, budget:2, concurrency:1, now,
    cached:{ a:{ ok:true, at:NOW-1000 } }, runChat:async()=>({ status:200, json:chatJson }) });
  const res=await t.start();
  assert.equal(Object.keys(res).length, 2);
  assert.equal(res.a.cached, true); assert.equal(res.b.ok, true);
  assert.equal(t.state.c, undefined);
});
test('tester: 401 halts and blocks remaining', async () => {
  const models=['a','b'].map(id=>({ id, chat:true }));
  const t=createTester({ provider:PROVIDERS.nvidia, key:'K', models, concurrency:1, now, runChat:async()=>({ status:401, json:{} }) });
  await t.start();
  assert.equal(t.halted, true); assert.equal(t.state.a,'fail'); assert.equal(t.state.b,'blocked');
});
test('tester: 429 retries then succeeds; exhausted retries fail', async () => {
  let calls=0;
  const t=createTester({ provider:PROVIDERS.nvidia, key:'K', models:[{ id:'a', chat:true }], concurrency:1, now,
    sleep:async()=>{}, rand:()=>0.5,
    runChat:async()=>{ calls++; return calls===1 ? { status:429, json:{} } : { status:200, json:chatJson }; } });
  const res=await t.start();
  assert.equal(res.a.ok, true); assert.equal(calls, 2);
  const t2=createTester({ provider:PROVIDERS.nvidia, key:'K', models:[{ id:'a', chat:true }], concurrency:1, now,
    sleep:async()=>{}, runChat:async()=>({ status:429, json:{} }) });
  const res2=await t2.start();
  assert.equal(res2.a.ok, false); assert.equal(res2.a.error, 'rate');
});
test('tester: stop() skips pending; classifyError map', async () => {
  const t=createTester({ provider:PROVIDERS.nvidia, key:'K', models:[{ id:'a', chat:true },{ id:'b', chat:true }], concurrency:1, now,
    runChat:async()=>{ t.stop(); return { status:200, json:chatJson }; } });
  await t.start();
  assert.equal(t.state.b, 'skipped');
  assert.equal(classifyError(null,403),'auth'); assert.equal(classifyError(null,500),'server');
});
test('chatOk accepts each provider response shape', () => {
  assert.equal(chatOk(PROVIDERS.nvidia,200,chatJson), true);
  assert.equal(chatOk(PROVIDERS.google,200,{ candidates:[{}] }), true);
  assert.equal(chatOk(PROVIDERS.anthropic,200,{ type:'message', content:[] }), true);
  assert.equal(chatOk(PROVIDERS.nvidia,500,chatJson), false);
});
test('custom self-hosted: listModels works with no key against local base', async () => {
  const fetchImpl = async (url) => { assert.equal(url,'http://127.0.0.1:11434/v1/models'); return okRes({ data:[{ id:'qwen2.5:3b' }] }); };
  const out = await listModels(PROVIDERS.custom, { relayUrl:'http://127.0.0.1:11434/v1', fetchImpl });
  assert.deepEqual(out.map(m=>m.id), ['qwen2.5:3b']);
});
test('nvidia request targets relay with Bearer key, never direct NVIDIA when relay set', () => {
  const { url, init } = modelsRequest(PROVIDERS.nvidia, { key:'nvapi-TEST', relayUrl:'http://127.0.0.1:45507/v1' });
  assert.equal(url, 'http://127.0.0.1:45507/v1/models');
  assert.equal(init.headers.Authorization, 'Bearer nvapi-TEST');
});
test('local engines are loopback, key-optional and free', () => {
  for (const id of ['ollama','lmstudio','llamacpp']){
    const p=PROVIDERS[id];
    assert.equal(p.local, true); assert.equal(p.tier,'local-free'); assert.equal(p.browser,'local');
    assert.equal(p.auth,'bearer-optional'); assert.equal(isFree(p), true);
    const { init } = modelsRequest(p, {});
    assert.equal(init.headers.Authorization, undefined);
  }
  assert.equal(PROVIDERS.ollama.openSource, true);
  assert.equal(PROVIDERS.llamacpp.openSource, true);
});
test('local engine base URL can be overridden for a non-default port', () => {
  assert.equal(resolveBase(PROVIDERS.ollama,'http://127.0.0.1:9999/v1/'), 'http://127.0.0.1:9999/v1');
  const { url } = modelsRequest(PROVIDERS.lmstudio, { relayUrl:'http://127.0.0.1:4321/v1' });
  assert.equal(url, 'http://127.0.0.1:4321/v1/models');
});
test('every provider declares a valid cost tier and browser-call status', () => {
  for (const id of PROVIDER_ORDER) assert.equal(isValidDescriptor(PROVIDERS[id]), true, id);
  assert.equal(PROVIDERS.nvidia.browser,'relay');
  assert.equal(PROVIDERS.openrouter.browser,'ok');
  assert.equal(PROVIDERS.otari.browser,'ok');
  assert.equal(PROVIDERS.groq.browser,'unverified');
});
test('free options exist without any paid account', () => {
  const free=PROVIDER_ORDER.map(id=>PROVIDERS[id]).filter(isFree).map(p=>p.id);
  for (const id of ['nvidia','ollama','lmstudio','llamacpp','openrouter','groq','google']) assert.ok(free.includes(id), id);
  assert.equal(isFree(PROVIDERS.openai), false);
  assert.equal(isFree(PROVIDERS.anthropic), false);
});
test('silent model tests are opt-in so visitor credits are never spent implicitly', () => {
  assert.equal(DEFAULT_SILENT_TESTS, false);
});
