// Settings panel v3: provider choice (incl. NVIDIA via relay), full model catalog,
// silent background tests with adjustable budget. textContent only; keys never logged.
import { PROVIDERS, PROVIDER_ORDER } from './providers.mjs';
import { createVault, fingerprint, redact } from './vault.mjs';
import { listModels, createTester } from './engine.mjs';
function el(doc, tag, attrs={}, ...kids){
  const n=doc.createElement(tag);
  for (const [k,v] of Object.entries(attrs)){
    if (k==='text') n.textContent=v;
    else if (k.startsWith('on') && typeof v==='function') n.addEventListener(k.slice(2), v);
    else if (v===true) n.setAttribute(k,'');
    else if (v!==false && v!=null) n.setAttribute(k,String(v));
  }
  for (const kid of kids) if (kid!=null) n.append(kid);
  return n;
}
function runtimeRoot(doc){ return doc.querySelector('#assistant,[data-assistant]') || doc; }
function bridgeToRuntime(doc, { baseUrl, model, key }){
  const scope=runtimeRoot(doc);
  const inputs=[...scope.querySelectorAll('input,textarea')];
  const byLabel=(re)=>inputs.find(i=>{
    const lab=i.labels?.[0]?.textContent || i.getAttribute('aria-label') || i.placeholder || '';
    return re.test(lab);
  });
  const urlI=byLabel(/provider url|base url/i), modI=byLabel(/^model$|model name/i), keyI=byLabel(/api key/i);
  let filled=0;
  for (const [inp,val] of [[urlI,baseUrl],[modI,model],[keyI,key]]){
    if (inp && val!=null){ inp.value=val; inp.dispatchEvent(new Event('input',{bubbles:true})); inp.dispatchEvent(new Event('change',{bubbles:true})); filled++; }
  }
  return filled===3;
}
export function mount(root, { doc=globalThis.document, win=globalThis.window, fetchImpl=globalThis.fetch } = {}){
  if (!root || !doc) return null;
  if (root.dataset.vvMounted) return null;
  root.dataset.vvMounted='1';
  const sessionStore = win?.sessionStorage, localStore = win?.localStorage;
  let vault = createVault({ store: sessionStore || undefined });
  let tester=null, models=[], fp=null, selected=null;
  const status=el(doc,'p',{ role:'status', 'aria-live':'polite', text:'Choose a provider, save a key, then load models.' });
  const providerSel=el(doc,'select',{ 'aria-label':'Provider' },
    ...PROVIDER_ORDER.map(id=>el(doc,'option',{ value:id, text:PROVIDERS[id].label })));
  const relayInput=el(doc,'input',{ type:'url', placeholder:'https://your-relay.example/v1', 'aria-label':'Relay base URL (NVIDIA)', style:'display:none;width:100%' });
  const relayNote=el(doc,'p',{ text:PROVIDERS.nvidia.relayHint, style:'display:none' });
  const keyInput=el(doc,'input',{ type:'password', autocomplete:'off', spellcheck:'false', 'aria-label':'API key', placeholder:'Paste key (never shown, never logged)' });
  const persistBox=el(doc,'input',{ type:'checkbox', id:'vv-persist' });
  const silentBox=el(doc,'input',{ type:'checkbox', checked:true, id:'vv-silent' });
  const budgetInput=el(doc,'input',{ type:'number', min:'1', max:'200', value:'40', 'aria-label':'Max models to test', style:'width:5em' });
  const filterInput=el(doc,'input',{ type:'search', placeholder:'Filter models…', 'aria-label':'Filter models' });
  const list=el(doc,'ul',{ role:'listbox', 'aria-label':'Models', style:'max-height:16em;overflow:auto;padding:0;list-style:none' });
  const progress=el(doc,'progress',{ max:'100', value:'0', style:'width:100%' });
  const help=el(doc,'ul',{}, ...PROVIDER_ORDER.map(id=>{
    const p=PROVIDERS[id];
    return el(doc,'li',{}, el(doc,'a',{ href:p.keyUrl, target:'_blank', rel:'noopener noreferrer', text:`${p.label} ↗` }), el(doc,'span',{ text:` — ${p.free}${p.cors==='no'?' · requires your relay':''}${p.cors==='yes-with-header'?' · browser header enabled':''}` }));
  }));
  function current(){ return PROVIDERS[providerSel.value]; }
  function budget(){ return Math.max(1, Math.min(200, parseInt(budgetInput.value,10)||40)); }
  function say(msg){ status.textContent = redact(msg, keyInput.value); }
  function badge(state){ return { ok:'✓ works', fail:'✕ failed', testing:'… testing', blocked:'⛔ blocked', skipped:'– skipped' }[state] || 'untested'; }
  function renderList(){
    list.textContent='';
    const q=filterInput.value.toLowerCase();
    const cached = fp ? vault.loadResults(current().id, fp) : {};
    for (const m of models){
      if (q && !m.id.toLowerCase().includes(q)) continue;
      const st = tester?.state[m.id] || (cached[m.id]?.ok ? 'ok' : cached[m.id] ? 'fail' : '');
      const btn=el(doc,'button',{ type:'button', role:'option', 'aria-selected':String(selected===m.id), text:m.id, onclick:()=>useModel(m.id) });
      list.append(el(doc,'li',{}, btn, el(doc,'span',{ text:`  ${badge(st)}${m.chat?'':' (not chat)'}` })));
    }
  }
  async function useModel(model){
    const p=current(); const key=keyInput.value.trim();
    if (!key){ say('Save a key first, then choose a model.'); return; }
    const baseUrl = p.needsRelay ? (relayInput.value.trim() || p.baseUrl) : p.baseUrl;
    selected=model;
    vault.saveSelection({ provider:p.id, model, relayUrl:relayInput.value.trim()||null });
    const ok = bridgeToRuntime(doc, { baseUrl, model, key });
    say(ok ? `Selected ${model}. Router settings updated.` :
      `Selected ${model}. Open ⚙ AI model settings → Advanced settings and set Provider URL to ${baseUrl} and Model to ${model}.`);
    renderList();
  }
  async function saveKey(){
    const p=current(); const key=keyInput.value.trim();
    if (!key){ say('Enter a key first.'); return false; }
    vault = createVault({ store: persistBox.checked ? (localStore||sessionStore) : (sessionStore||localStore) });
    vault.saveKey(p.id, key);
    fp = await fingerprint(key);
    say(`Key saved for ${p.label} (${persistBox.checked?'this browser':'this tab only'}).`);
    return true;
  }
  async function loadModels(){
    const p=current(); const key=keyInput.value.trim();
    if (!key){ say('Missing key — setup stopped. Save a key first.'); return; }
    if (p.needsRelay && !relayInput.value.trim()){ say(p.relayHint); return; }
    if (!(await saveKey())) return;
    say(`Loading models from ${p.label}…`);
    try {
      models = await listModels(p, { key, relayUrl:relayInput.value.trim(), fetchImpl });
      say(`${models.length} models loaded (${models.filter(m=>m.chat).length} chat-capable). All are listed; tests are capped by the budget below.`);
      renderList();
      if (silentBox.checked) startTests();
    } catch (e){ say(`Could not load models: ${e.code||'error'} — ${e.message}`); }
  }
  async function startTests(){
    const p=current(); const key=keyInput.value.trim();
    if (!key || !models.length){ say('Load models with a saved key first.'); return; }
    if (!fp) fp = await fingerprint(key);
    tester?.stop();
    const cached = vault.loadResults(p.id, fp);
    const cap = budget();
    let doneCount=0; const total=Math.min(models.filter(m=>m.chat).length, cap);
    tester = createTester({ provider:p, key, relayUrl:relayInput.value.trim(), models, fetchImpl, cached, budget:cap,
      onEvent:(e)=>{
        if (e.type==='model'){ renderList(); if (e.result) vault.saveResult(p.id, fp, e.model, e.result);
          if (e.status==='ok'||e.status==='fail'){ doneCount++; progress.value=String(Math.round(100*doneCount/Math.max(total,1))); } }
        if (e.type==='halt') say('Key rejected (401/403). Testing stopped; remaining models blocked.');
        if (e.type==='done') say(`Silent tests finished: ${e.summary.ok} working, ${e.summary.fail} failed, ${e.summary.queued} queued. Pick any ✓ model.`);
      } });
    say(`Silent background tests started (budget ${cap}, 2 at a time). You can keep using the page; results appear as they finish.`);
    tester.start().catch(()=>say('Tests stopped unexpectedly; partial results kept.'));
  }
  const panel=el(doc,'details',{ class:'voxvow-providers' },
    el(doc,'summary',{ text:'Providers, models & silent tests' }),
    providerSel, relayNote, relayInput,
    el(doc,'label',{ text:'API key ' }, keyInput),
    el(doc,'label',{ for:'vv-persist', text:' Remember on this browser (otherwise tab-only) ' }, persistBox),
    el(doc,'div',{},
      el(doc,'button',{ type:'button', text:'Save key', onclick:saveKey }),
      el(doc,'button',{ type:'button', text:'Load models', onclick:loadModels }),
      el(doc,'button',{ type:'button', text:'Test all (silent)', onclick:startTests }),
      el(doc,'button',{ type:'button', text:'Stop tests', onclick:()=>{ tester?.stop(); say('Tests stopped.'); renderList(); } }),
      el(doc,'button',{ type:'button', text:'Forget key & results', onclick:()=>{ vault.forget(current().id); keyInput.value=''; relayInput.value=''; fp=null; models=[]; selected=null; tester?.stop(); renderList(); say('Key and test results deleted from this origin.'); } })),
    el(doc,'label',{ for:'vv-silent', text:' Run silent background tests after loading (uses your provider credits) ' }, silentBox),
    el(doc,'label',{ text:' Max models to test per run ' }, budgetInput),
    progress, filterInput, list, status,
    el(doc,'details',{}, el(doc,'summary',{ text:'What is an API key and how do I get one?' }), help,
      el(doc,'p',{ text:'An API key is a private code from a provider; it is not your password. Free tiers have limits and vary by region. Tests send a tiny fixed probe to your chosen router only; results are stored without the key. Large catalogs may take a while; you can stop anytime.' })));
  providerSel.addEventListener('change',()=>{
    const p=current();
    relayInput.style.display = p.needsRelay?'':'none';
    relayNote.style.display = p.needsRelay?'':'none';
    keyInput.placeholder = `Paste key (${p.keyHint})`;
    const sel=vault.loadSelection();
    if (sel?.provider===p.id && sel.relayUrl) relayInput.value=sel.relayUrl;
    const saved=vault.loadKey(p.id); if (saved) keyInput.value=saved;
    models=[]; selected=null; renderList(); say(`${p.label} selected. ${p.free}.`);
  });
  filterInput.addEventListener('input', renderList);
  win?.addEventListener?.('pagehide', ()=>tester?.stop());
  win?.addEventListener?.('storage', ()=>{ const sel=vault.loadSelection(); if (sel) say(`Selection synced: ${sel.provider}/${sel.model}.`); });
  root.append(panel);
  const savedSel=vault.loadSelection();
  if (savedSel?.provider && PROVIDERS[savedSel.provider]) providerSel.value=savedSel.provider;
  providerSel.dispatchEvent(new Event('change'));
  return { panel, get tester(){ return tester; } };
}
