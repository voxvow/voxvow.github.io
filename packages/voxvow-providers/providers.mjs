// Provider registry + pure request builders. No DOM, no network calls here.
// Keys are attached only to the selected router host, never in URLs (spec §4).
export const PROVIDERS = Object.freeze({
  otari:      { id:'otari', label:'Hosted Otari (default)', baseUrl:'https://api.otari.ai/api/v1', style:'openai', auth:'bearer', keyUrl:'https://otari.ai/', keyHint:'otk_…', free:'Hackathon credits for early registrants', cors:'yes', defaultModel:'alibaba/qwen3.8-flash' },
  openrouter: { id:'openrouter', label:'OpenRouter', baseUrl:'https://openrouter.ai/api/v1', style:'openai', auth:'bearer', keyUrl:'https://openrouter.ai/keys', keyHint:'sk-or-…', free:'Some free models', cors:'yes' },
  nvidia:     { id:'nvidia', label:'NVIDIA NIM', baseUrl:'https://integrate.api.nvidia.com/v1', style:'openai', auth:'bearer', keyUrl:'https://build.nvidia.com/settings/api-keys', keyHint:'nvapi-…', free:'Free tier (~40 RPM); credit policy varies — check build.nvidia.com', cors:'no', needsRelay:true,
                relayHint:'NVIDIA does not allow direct browser calls (no CORS). Run tools/nvidia-relay.mjs locally, or use your own HTTPS relay / LiteLLM / self-hosted Otari, and paste its base URL here. Your key is sent only to the relay you choose.' },
  openai:     { id:'openai', label:'OpenAI', baseUrl:'https://api.openai.com/v1', style:'openai', auth:'bearer', keyUrl:'https://platform.openai.com/api-keys', keyHint:'sk-…', free:'Billing may be required', cors:'yes' },
  groq:       { id:'groq', label:'Groq', baseUrl:'https://api.groq.com/openai/v1', style:'openai', auth:'bearer', keyUrl:'https://console.groq.com/keys', keyHint:'gsk_…', free:'Free tier', cors:'yes' },
  google:     { id:'google', label:'Google AI Studio', baseUrl:'https://generativelanguage.googleapis.com/v1beta', style:'google', auth:'goog-header', keyUrl:'https://aistudio.google.com/apikey', keyHint:'AIza…', free:'Free tier', cors:'yes' },
  anthropic:  { id:'anthropic', label:'Anthropic', baseUrl:'https://api.anthropic.com/v1', style:'anthropic', auth:'anthropic', keyUrl:'https://console.anthropic.com/settings/keys', keyHint:'sk-ant-…', free:'Billing may be required', cors:'yes-with-header' },
});
export const PROVIDER_ORDER = Object.freeze(['otari','openrouter','nvidia','openai','groq','google','anthropic']);
const NON_CHAT = /embed|rerank|retrieval|reward|guard|safety|moderation|parse|deplot|ocr|kosmos|fuyu|neva|clip|siglip|tts|asr|whisper|canary|parakeet|fastpitch|riva/i;
export function isChatModelId(id){ return typeof id==='string' && id.length>0 && !NON_CHAT.test(id); }
export function resolveBase(provider, relayUrl){
  if (provider.needsRelay && relayUrl) return String(relayUrl).replace(/\/+$/,'');
  return provider.baseUrl;
}
export function authHeaders(provider, key){
  if (!key) throw new Error('missing key');
  switch (provider.auth){
    case 'bearer': return { Authorization:`Bearer ${key}` };
    case 'goog-header': return { 'x-goog-api-key': key }; // header, never ?key= (spec §4)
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
