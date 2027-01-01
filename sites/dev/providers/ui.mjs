// Settings panel v9: NVIDIA + free/local engines, honest cost and browser-call badges,
// silent tests OPT-IN (never spends visitor credits without a click).
// After picking a model, the visitor presses "Save and start" in the runtime card above.
// textContent only; keys never logged; panel inputs excluded from the runtime bridge.
import { PROVIDERS, PROVIDER_ORDER, DEFAULT_SILENT_TESTS, isFree } from './providers.mjs';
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
export function filterPanelInputs(inputs){
  return [...inputs].filter(i=>!(i.closest && i.closest('.voxvow-providers')));
}
function runtimeRoot(doc){ return doc.querySelector('#assistant,[data-assistant]') || doc; }
function bridgeToRuntime(doc, { baseUrl, model, key }){
  const scope=runtimeRoot(doc);
  const inputs=filterPanelInputs(scope.querySelectorAll('input,textarea'));
  const byLabel=(re)=>inputs.find(i=>{
    const lab=i.labels?.[0]?.textContent || i.getAttribute('aria-label') || i.placeholder || '';
    return re.test(lab);
  });
  const urlI=byLabel(/provider url|base url/i), modI=byLabel(/^model$|model name/i), keyI=byLabel(/api key/i);
  let filled=0;
  for (const [inp,val] of [[urlI,baseUrl],[modI,model],[keyI,key||'local']]){
    if (inp && val!=null){ inp.value=val; inp.dispatchEvent(new Event('input',{bubbles:true})); inp.dispatchEvent(new Event('change',{bubbles:true})); filled++; }
  }
  return filled===3;
}
const BROWSER_NOTE={ ok:'browser calls verified', relay:'needs your relay', local:'runs locally', unverified:'browser calls not measured' };
export function mount(root, { doc=globalThis.document, win=globalThis.window, fetchImpl=globalThis.fetch } = {}){
  if (!root || !doc) return null;
  if (root.dataset.vvMounted) return null;
  root.dataset.vvMounted='1';
  const sessionStore = win?.sessionStorage, localStore = win?.localStorage;
  let vault = createVault({ store: sessionStore || undefined });
  let tester=null, models=[], fp=null, selected=null;
  const status=el(doc,'p',{ role:'status', 'aria-live':'polite', text:'Pick a provider. Local engines are free; NVIDIA needs the relay URL printed by tools/nvidia-relay.mjs.' });
  const providerSel=el(doc,'select',{ 'aria-label':'Provider' },
    ...PROVIDER_ORDER.map(id=>el(doc,'option',{ value:id, text:PROVIDERS[id].label })));
  const baseInput=el(doc,'input',{ type:'url', placeholder:'Base URL — relay for NVIDIA, or your local engine address', 'aria-label':'Relay / base URL', style:'width:100%' });
  const baseNote=el(doc,'p',{ text:PROVIDERS.nvidia.relayHint });
  const keyInput=el(doc,'input',{ type:'password', autocomplete:'off', spellcheck:'false', 'aria-label':'NVIDIA key', placeholder:'nvapi-… (never shown, never logged)' });
  const persistBox=el(doc,'input',{ type:'checkbox', id:'vv-persist' });
  const silentBox=el(doc,'input',{ type:'checkbox', id:'vv-silent', checked:DEFAULT_SILENT_TESTS });
  const budgetInput=el(doc,'input',{ type:'number', min:'1', max:'200', value:'40', 'aria-label':'Max models to test', style:'width:5em' });
  const filterInput=el(doc,'input',{ type:'search', placeholder:'Filter models…', 'aria-label':'Filter models' });
  const list=el(doc,'ul',{ role:'listbox', 'aria-label':'Models', style:'max-height:16em;overflow:auto;padding:0;list-style:none' });
  const progress=el(doc,'progress',{ max:'100', value:'0', style:'width:100%' });
  const help=el(doc,'ul',{}, ...PROVIDER_ORDER.map(id=>{
    const p=PROVIDERS[id];
    return el(doc,'li',{},
      el(doc,'a',{ href:p.keyUrl, target:'_blank', rel:'noopener noreferrer', text:`${p.label} ↗` }),
      el(doc,'span',{ text:` — ${p.free} · ${BROWSER_NOTE[p.browser]}${p.openSource?' · open source':''}` }));
  }));
  function current(){ return PROVIDERS[providerSel.value]; }
  function needsOverride(){ const p=current(); return p.needsRelay || p.needsBase || p.local; }
  function keyOptional(){ return current().auth==='bearer-optional'; }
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
  async function ensureFp(){
    const key=keyInput.value.trim();
    fp = await fingerprint(key || (current().id+':'+baseInput.value.trim()));
  }
  async function useModel(model){
    const p=current(); const key=keyInput.value.trim();
    if (!key && !keyOptional()){ say('Save a key first, then choose a model.'); return; }
    if ((p.needsRelay||p.needsBase) && !baseInput.value.trim()){ say('Set the relay/base URL first.'); return; }
    const baseUrl = needsOverride() ? (baseInput.value.trim() || p.baseUrl) : p.baseUrl;
    selected=model;
    vault.saveSelection({ provider:p.id, model, relayUrl:baseInput.value.trim()||null });
    const ok = bridgeToRuntime(doc, { baseUrl, model, key });
    say(ok ? `Selected ${model}. Now press "Save and start" in ⚙ AI model settings above to apply it.` :
      `Selected ${model}. In ⚙ AI model settings → Advanced settings set Provider URL ${baseUrl}, Model ${model}, your key, then Save and start.`);
    renderList();
  }
  async function saveKey(){
    const p=current(); const key=keyInput.value.trim();
    if (!key && !keyOptional()){ say('Enter a key first.'); return false; }
    vault = createVault({ store: persistBox.checked ? (localStore||sessionStore) : (sessionStore||localStore) });
    if (key) vault.saveKey(p.id, key);
    await ensureFp();
    say(key ? `Key saved for ${p.label} (${persistBox.checked?'this browser':'this tab only'}).` : `Using ${p.label} with no key.`);
    return true;
  }
  async function loadModels(){
    const p=current(); const key=keyInput.value.trim();
    if (!key && !keyOptional()){ say('Missing key — setup stopped. Save a key first.'); return; }
    if ((p.needsRelay||p.needsBase) && !baseInput.value.trim()){ say(p.relayHint||'Set the base URL.'); return; }
    if (!(await saveKey())) return;
    say(`Loading models from ${p.label}…`);
    try {
      models = await listModels(p, { key, relayUrl:baseInput.value.trim(), fetchImpl });
      renderList();
      if (silentBox.checked) startTests();
      else say(`${models.length} models loaded (${models.filter(m=>m.chat).length} chat-capable). Press "Test all" when you want to spend probes; otherwise pick a model directly.`);
    } catch (e){ say(`Could not load models: ${e.code||'error'} — ${e.message}`); }
  }
  async function startTests(){
    const p=current(); const key=keyInput.value.trim();
    if ((!key && !keyOptional()) || !models.length){ say('Load models first.'); return; }
    if (!fp) await ensureFp();
    tester?.stop();
    const cached = vault.loadResults(p.id, fp);
    const cap = budget();
    let doneCount=0; const total=Math.min(models.filter(m=>m.chat).length, cap);
    tester = createTester({ provider:p, key, relayUrl:baseInput.value.trim(), models, fetchImpl, cached, budget:cap,
      onEvent:(e)=>{
        if (e.type==='model'){ renderList(); if (e.result) vault.saveResult(p.id, fp, e.model, e.result);
          if (e.status==='ok'||e.status==='fail'){ doneCount++; progress.value=String(Math.round(100*doneCount/Math.max(total,1))); } }
        if (e.type==='halt') say('Key rejected (401/403). Testing stopped; remaining models blocked.');
        if (e.type==='done') say(`Tests finished: ${e.summary.ok} working, ${e.summary.fail} failed, ${e.summary.queued} queued. Pick any ✓ model, then Save and start above.`);
      } });
    say(`Testing up to ${cap} models, 2 at a time${isFree(p)?'':' — this uses your provider credits'}. Results appear as they finish.`);
    tester.start().catch(()=>say('Tests stopped unexpectedly; partial results kept.'));
  }
  const panel=el(doc,'details',{ class:'voxvow-providers', style:'margin:0.75rem 0' },
    el(doc,'summary',{ text:'AI provider, models & tests' }),
    baseNote, baseInput,
    el(doc,'label',{ text:'API key ' }, keyInput),
    el(doc,'label',{ for:'vv-persist', text:' Remember on this browser (otherwise tab-only) ' }, persistBox),
    el(doc,'div',{},
      el(doc,'button',{ type:'button', text:'Save key', onclick:saveKey }),
      el(doc,'button',{ type:'button', text:'Load models', onclick:loadModels }),
      el(doc,'button',{ type:'button', text:'Test all', onclick:startTests }),
      el(doc,'button',{ type:'button', text:'Stop tests', onclick:()=>{ tester?.stop(); say('Tests stopped.'); renderList(); } }),
      el(doc,'button',{ type:'button', text:'Forget key & results', onclick:()=>{ vault.forget(current().id); keyInput.value=''; baseInput.value=''; fp=null; models=[]; selected=null; tester?.stop(); renderList(); say('Key and test results deleted from this origin.'); } })),
    el(doc,'label',{ for:'vv-silent', text:' Auto-test after loading (off by default; paid providers charge for probes) ' }, silentBox),
    el(doc,'label',{ text:' Max models to test per run ' }, budgetInput),
    progress, filterInput, list, status,
    el(doc,'details',{}, el(doc,'summary',{ text:'All providers, cost and browser support' }), providerSel, help,
      el(doc,'p',{ text:'The ⚙ AI model settings card above handles one-click connect and saving. Local engines cost nothing and need no account. NVIDIA blocks direct browser calls, so it goes through a relay you run; your key is sent only to that relay.' })));
  providerSel.addEventListener('change',()=>{
    const p=current();
    baseInput.style.display = needsOverride()?'':'none';
    baseNote.style.display = needsOverride()?'':'none';
    baseNote.textContent = p.relayHint||'';
    baseInput.value = p.local ? p.baseUrl : (vault.loadSelection()?.provider===p.id ? (vault.loadSelection()?.relayUrl||'') : '');
    keyInput.placeholder = keyOptional() ? 'Optional — leave blank for a local engine' : `Paste key (${p.keyHint})`;
    const saved=vault.loadKey(p.id); if (saved) keyInput.value=saved;
    models=[]; selected=null; renderList(); say(`${p.label} — ${p.free}. ${BROWSER_NOTE[p.browser]}.`);
  });
  filterInput.addEventListener('input', renderList);
  win?.addEventListener?.('pagehide', ()=>tester?.stop());
  win?.addEventListener?.('storage', ()=>{ const sel=vault.loadSelection(); if (sel) say(`Selection synced: ${sel.provider}/${sel.model}.`); });
  root.append(panel);
  const savedSel=vault.loadSelection();
  providerSel.value = (savedSel?.provider && PROVIDERS[savedSel.provider]) ? savedSel.provider : PROVIDER_ORDER[0];
  providerSel.dispatchEvent(new Event('change'));
  return { panel, get tester(){ return tester; } };
}
