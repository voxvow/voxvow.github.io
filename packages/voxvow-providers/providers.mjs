// Provider registry + pure request builders. No DOM, no network here.
// Keys attach only to the selected router host, never in URLs (spec §4).
// browser: 'ok' = evidenced browser CORS | 'relay' = needs your relay | 'local' = loopback
//          engine | 'unverified' = not measured yet (run tools/probe_providers.sh).
// tier:    'local-free' | 'free-tier' | 'credits' | 'paid' | 'byok'.
// Local engine ports are the EXTERNAL tools' own defaults (not VoxVow dev ports) and are
// editable in the panel; VoxVow's own servers still use dynamic ports via the CLI.
export const DEFAULT_SILENT_TESTS = false;   // spending visitor credits must be opt-in
export const PROVIDERS = Object.freeze({
  nvidia:     { id:'nvidia', label:'NVIDIA NIM (free tier, via your relay)', baseUrl:'https://integrate.api.nvidia.com/v1',
                style:'openai', auth:'bearer', tier:'free-tier', browser:'relay', needsRelay:true, openSource:false,
                keyUrl:'https://build.nvidia.com/settings/api-keys', keyHint:'nvapi-…', defaultModel:'meta/llama-3.1-70b-instruct',
                free:'Free tier (~40 RPM)',
                relayHint:'NVIDIA sends no CORS headers, so the browser cannot call it directly. Run tools/nvidia-relay.mjs and paste its printed URL here (local demo), or use your own HTTPS relay for the public site. Your key is sent only to that relay.' },
  ollama:     { id:'ollama', label:'Ollama — local, open source, free', baseUrl:'http://127.0.0.1:11434/v1',
                style:'openai', auth:'bearer-optional', tier:'local-free', browser:'local', local:true, openSource:true,
                keyUrl:'https://ollama.com/library', keyHint:'no key needed', defaultModel:'qwen2.5:3b',
                free:'Free · runs on your machine · no account',
                relayHint:'Start Ollama, then pull a tool-capable model (e.g. qwen2.5:3b). For browser calls set OLLAMA_ORIGINS to your site origin. Edit the URL if your port differs.' },
  lmstudio:   { id:'lmstudio', label:'LM Studio — local, free', baseUrl:'http://127.0.0.1:1234/v1',
                style:'openai', auth:'bearer-optional', tier:'local-free', browser:'local', local:true, openSource:false,
                keyUrl:'https://lmstudio.ai/', keyHint:'no key needed',
                free:'Free · runs on your machine',
                relayHint:'In LM Studio open the Developer/Server tab, load a model and start the server. Enable CORS in its settings. Edit the URL if your port differs.' },
  llamacpp:   { id:'llamacpp', label:'llama.cpp server — local, open source, free', baseUrl:'http://127.0.0.1:8080/v1',
                style:'openai', auth:'bearer-optional', tier:'local-free', browser:'local', local:true, openSource:true,
                keyUrl:'https://github.com/ggml-org/llama.cpp', keyHint:'no key needed',
                free:'Free · runs on your machine · no account',
                relayHint:'Run llama-server with an OpenAI-compatible endpoint and a tool-capable GGUF model. Edit the URL if your port differs.' },
  openrouter: { id:'openrouter', label:'OpenRouter — some free models', baseUrl:'https://openrouter.ai/api/v1',
                style:'openai', auth:'bearer', tier:'free-tier', browser:'ok', openSource:false,
                keyUrl:'https://openrouter.ai/keys', keyHint:'sk-or-…', free:'Free models (daily limits)',
                relayHint:'Pick a model whose id ends in :free to stay on the free allowance.' },
  groq:       { id:'groq', label:'Groq — free tier', baseUrl:'https://api.groq.com/openai/v1',
                style:'openai', auth:'bearer', tier:'free-tier', browser:'unverified', openSource:false,
                keyUrl:'https://console.groq.com/keys', keyHint:'gsk_…', free:'Free tier',
                relayHint:'Browser CORS not measured yet — run tools/probe_providers.sh before relying on it.' },
  google:     { id:'google', label:'Google AI Studio — free tier', baseUrl:'https://generativelanguage.googleapis.com/v1beta',
                style:'google', auth:'goog-header', tier:'free-tier', browser:'unverified', openSource:false,
                keyUrl:'https://aistudio.google.com/apikey', keyHint:'AIza…', free:'Free tier',
                relayHint:'Key is sent as a header, never in the URL. Browser CORS not measured yet.' },
  otari:      { id:'otari', label:'Hosted Otari — site default router', baseUrl:'https://api.otari.ai/api/v1',
                style:'openai', auth:'bearer', tier:'credits', browser:'ok', openSource:true,
                keyUrl:'https://otari.ai/', keyHint:'otk_…', defaultModel:'alibaba/qwen3.8-flash',
                free:'Hackathon credits for registrants; otherwise paid',
                relayHint:'This is the published default router the conformance check uses. You choose the spending limit and expiry on your Otari key.' },
  openai:     { id:'openai', label:'OpenAI — paid', baseUrl:'https://api.openai.com/v1',
                style:'openai', auth:'bearer', tier:'paid', browser:'ok', openSource:false,
                keyUrl:'https://platform.openai.com/api-keys', keyHint:'sk-…', free:'Billing required' },
  anthropic:  { id:'anthropic', label:'Anthropic — paid', baseUrl:'https://api.anthropic.com/v1',
                style:'anthropic', auth:'anthropic', tier:'paid', browser:'unverified', openSource:false,
                keyUrl:'https://console.anthropic.com/settings/keys', keyHint:'sk-ant-…', free:'Billing required',
                relayHint:'Sends the browser-access header. Browser CORS not measured yet.' },
  custom:     { id:'custom', label:'Custom / self-hosted (LiteLLM, self-hosted Otari, vLLM)', baseUrl:'',
                style:'openai', auth:'bearer-optional', tier:'byok', browser:'unverified', needsBase:true, openSource:true,
                keyUrl:'https://docs.litellm.ai/', keyHint:'local key, or leave blank', free:'Your infrastructure',
                relayHint:'Any OpenAI-compatible base URL. Key optional for local routers.' },
});
export const PROVIDER_ORDER = Object.freeze(['nvidia','ollama','lmstudio','llamacpp','openrouter','groq','google','otari','openai','anthropic','custom']);
const TIERS=new Set(['local-free','free-tier','credits','paid','byok']);
const BROWSER=new Set(['ok','relay','local','unverified']);
export function isFree(p){ return !!p && (p.tier==='local-free' || p.tier==='free-tier'); }
export function isValidDescriptor(p){
  return !!p && typeof p.id==='string' && TIERS.has(p.tier) && BROWSER.has(p.browser)
    && (p.needsBase ? p.baseUrl==='' : /^https?:\/\//.test(p.baseUrl));
}
const NON_CHAT = /embed|rerank|retrieval|reward|guard|safety|moderation|parse|deplot|ocr|kosmos|fuyu|neva|clip|siglip|tts|asr|whisper|canary|parakeet|fastpitch|riva/i;
export function isChatModelId(id){ return typeof id==='string' && id.length>0 && !NON_CHAT.test(id); }
export function resolveBase(provider, overrideUrl){
  if (overrideUrl && (provider.needsRelay || provider.needsBase || provider.local)) return String(overrideUrl).replace(/\/+$/,'');
  if (provider.needsBase) throw new Error('custom provider requires a base URL');
  return provider.baseUrl;
}
export function authHeaders(provider, key){
  if (provider.auth==='bearer-optional') return key ? { Authorization:`Bearer ${key}` } : {};
  if (!key) throw new Error('missing key');
  switch (provider.auth){
    case 'bearer': return { Authorization:`Bearer ${key}` };
    case 'goog-header': return { 'x-goog-api-key': key };
    case 'anthropic': return { 'x-api-key': key, 'anthropic-version':'2023-06-01', 'anthropic-dangerous-direct-browser-access':'true' };
    default: throw new Error('unknown auth style');
  }
}
export function modelsRequest(provider, { key, relayUrl } = {}){
  const base = resolveBase(provider, relayUrl);
  const headers = authHeaders(provider, key);
  const url = provider.style==='google' ? `${base}/models?pageSize=1000` : `${base}/models`;
  return { url, init:{ method:'GET', headers } };
}
export function chatRequest(provider, { key, model, message='Reply with OK.', relayUrl, maxTokens=4, signal } = {}){
  const base = resolveBase(provider, relayUrl);
  const headers = { 'content-type':'application/json', ...authHeaders(provider, key) };
  if (provider.style==='anthropic')
    return { url:`${base}/messages`, init:{ method:'POST', headers, signal, body:JSON.stringify({ model, max_tokens:maxTokens, messages:[{ role:'user', content:message }] }) } };
  if (provider.style==='google')
    return { url:`${base}/models/${encodeURIComponent(model)}:generateContent`, init:{ method:'POST', headers, signal, body:JSON.stringify({ contents:[{ role:'user', parts:[{ text:message }] }], generationConfig:{ maxOutputTokens:maxTokens, temperature:0 } }) } };
  return { url:`${base}/chat/completions`, init:{ method:'POST', headers, signal, body:JSON.stringify({ model, max_tokens:maxTokens, temperature:0, messages:[{ role:'user', content:message }] }) } };
}
export function chatOk(provider, status, json){
  if (status<200 || status>=300) return false;
  if (provider.style==='google') return Array.isArray(json?.candidates);
  if (provider.style==='anthropic') return json?.type==='message' || Array.isArray(json?.content);
  return typeof json?.choices?.[0]?.message?.content==='string' || Array.isArray(json?.choices);
}
