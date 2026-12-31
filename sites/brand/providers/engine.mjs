// Model catalog + silent background tester. Injectable fetch/clock/sleep for date-independent tests.
import { modelsRequest, chatRequest, chatOk } from './providers.mjs';
export function classifyError(err, status){
  if (status===401||status===403) return 'auth';
  if (status===429) return 'rate';
  if (status>=500) return 'server';
  if (status) return 'http';
  if (err && /fetch|network|cors|failed/i.test(String(err.message||err))) return 'cors-or-network';
  return 'error';
}
export async function listModels(provider, { key, relayUrl, fetchImpl=globalThis.fetch } = {}){
  const { url, init } = modelsRequest(provider, { key, relayUrl });
  let res;
  try { res = await fetchImpl(url, init); }
  catch (e){
    const err = new Error('Browser blocked the request (CORS) or network failed.' + (provider.needsRelay ? ' Set a relay URL.' : ''));
    err.code='cors-or-network'; throw err;
  }
  if (!res.ok){ const err=new Error(`HTTP ${res.status}`); err.code=classifyError(null,res.status); err.status=res.status; throw err; }
  const json = await res.json();
  let ids;
  if (provider.style==='google')
    ids=(json.models||[]).filter(m=>(m.supportedGenerationMethods||[]).includes('generateContent')).map(m=>String(m.name||'').replace(/^models\//,''));
  else ids=(json.data||[]).map(m=>m.id).filter(Boolean);
  const seen=new Set(); const out=[];
  for (const id of ids.sort()){ if (seen.has(id)) continue; seen.add(id); out.push({ id, chat: isChat(id) }); }
  return out;
}
import { isChatModelId as isChat } from './providers.mjs';
export function createTester(opts = {}){
  const { provider, key, relayUrl, models=[], fetchImpl=globalThis.fetch,
          now=()=>Date.now(), rand=()=>0.5, sleep=(ms)=>new Promise(r=>setTimeout(r,ms)),
          concurrency=2, budget=40, timeoutMs=25000, maxRetries=2, baseDelayMs=1000,
          ttlMs=86400000, cached={}, onEvent=()=>{}, runChat } = opts;
  const queue = models.filter(m=>m.chat!==false).slice(0,budget).map(m=>typeof m==='string'?m:m.id);
  const state={}, results={}; let stopped=false, halted=false, started=false;
  const controllers=new Set();
  for (const m of queue){
    const c=cached[m];
    if (c && c.ok && now()-c.at < ttlMs){ state[m]='ok'; results[m]={ ...c, cached:true }; }
    else state[m]='pending';
  }
  const emit=e=>{ try{ onEvent(e); }catch{} };
  async function defaultRunChat(model, signal){
    const { url, init } = chatRequest(provider, { key, model, relayUrl, signal, maxTokens:4 });
    const res = await fetchImpl(url, init);
    let json=null; try{ json=await res.json(); }catch{}
    return { status:res.status, json };
  }
  const run = runChat || defaultRunChat;
  async function attempt(model){
    const ctrl=new AbortController(); controllers.add(ctrl);
    const t=setTimeout(()=>ctrl.abort(), timeoutMs);
    try { const { status, json } = await run(model, ctrl.signal); return { ok:chatOk(provider,status,json), status }; }
    catch (e){ return { ok:false, error:classifyError(e,null) }; }
    finally { clearTimeout(t); controllers.delete(ctrl); }
  }
  async function runOne(model){
    if (stopped||halted){ state[model]='skipped'; return; }
    state[model]='testing'; emit({ type:'model', model, status:'testing' });
    const t0=now(); let n=0, last=null;
    while (n<=maxRetries && !stopped && !halted){
      last=await attempt(model);
      if (last.ok){
        const r={ ok:true, ms:now()-t0, at:now() };
        results[model]=r; state[model]='ok'; emit({ type:'model', model, status:'ok', result:r }); return;
      }
      const code=last.error || classifyError(null,last.status);
      if (code==='auth'){
        halted=true; state[model]='fail'; results[model]={ ok:false, error:'auth', at:now() };
        emit({ type:'model', model, status:'fail', result:results[model] }); emit({ type:'halt', reason:'auth' }); return;
      }
      if ((code==='rate'||code==='server') && n<maxRetries){ n++; await sleep(baseDelayMs*Math.pow(2,n-1)*(0.5+rand())); continue; }
      break;
    }
    const r={ ok:false, error:(last&&(last.error||classifyError(null,last.status)))||'error', at:now() };
    results[model]=r; state[model]=stopped?'skipped':'fail';
    emit({ type:'model', model, status:state[model], result:r });
  }
  async function worker(startIdx){
    for (let i=startIdx;i<queue.length;i+=concurrency){
      if (stopped||halted) break;
      const m=queue[i]; if (state[m]==='ok') continue;
      await runOne(m);
    }
  }
  return {
    state, results,
    get halted(){ return halted; },
    stop(){ stopped=true; for (const c of controllers) c.abort();
      for (const m of queue) if (state[m]==='pending'||state[m]==='testing') state[m]='skipped';
      emit({ type:'stopped' }); },
    async start(){
      if (started) return results; started=true;
      emit({ type:'start', total:queue.length, budget });
      const workers=[]; for (let w=0;w<Math.min(concurrency,queue.length);w++) workers.push(worker(w));
      await Promise.all(workers);
      if (halted) for (const m of queue) if (state[m]==='pending') state[m]='blocked';
      emit({ type:'done', results, summary:{ ok:Object.values(results).filter(r=>r.ok).length, fail:Object.values(results).filter(r=>!r.ok).length, queued:queue.length } });
      return results;
    },
  };
}
