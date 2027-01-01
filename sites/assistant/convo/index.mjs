// Full-duplex conversation kit v4. Default OFF; mic only after an explicit click.
// Additive: never edits the runtime; never clicks confirmation/consent/booking buttons.
// v4: real runtime markup (.ns-msg.bot, #ns-input, #ns-send, [data-act="confirm"]),
// baseline reply snapshot, and turn-active gating so barge-in starts a NEW request.
import { createProtocol, shouldAcceptTranscript } from './protocol.mjs';
import { createVad } from './vad.mjs';
export { createProtocol, splitSentences, nextBackoff, shouldAcceptTranscript } from './protocol.mjs';
export { createVad } from './vad.mjs';
const PANEL='.voxvow-providers,.voxvow-convo,.voxvow-shell';
const DIALOG='dialog,[role="dialog"],[data-confirm],[data-consent]';
const MESSAGE_RE=/message|ask|type|say|chat|speak|request|संदेश|पूछ|बात/i;
const SEND_RE=/send|ask|➤|→|भेज/i;
const BLOCK_RE=/confirm|cancel|approve|decline|allow|deny|book|hold|pay|order|purchase|submit|save|delete|remove/i;
const NON_TEXT=new Set(['password','number','date','time','email','checkbox','radio','url','file','range','color','hidden']);
export const DEFAULT_REPLY_SELECTOR='[data-role="assistant"],[data-author="assistant"],.msg-assistant,.assistant-message,[data-message="assistant"],.ns-msg.bot';
export const DEFAULT_CONFIRM_SELECTOR='dialog[open],[role="dialog"],[data-confirm],[data-consent],[data-act="confirm"]';
function el(doc, tag, attrs={}, ...kids){
  const n=doc.createElement(tag);
  for (const [k,v] of Object.entries(attrs)){
    if (k==='text') n.textContent=v;
    else if (k.startsWith('on') && typeof v==='function') n.addEventListener(k.slice(2), v);
    else if (v!==false && v!=null) n.setAttribute(k,String(v));
  }
  for (const kid of kids) if (kid!=null) n.append(kid);
  return n;
}
export function isVisible(n){
  if (!n || typeof n.getClientRects!=='function') return false;
  if (n.getClientRects().length===0) return false;
  const cs=(typeof getComputedStyle==='function')?getComputedStyle(n):null;
  return !cs || (cs.display!=='none' && cs.visibility!=='hidden' && cs.opacity!=='0');
}
export function readOptsFromHost(host){
  const g=k=>(host&&typeof host.getAttribute==='function')?host.getAttribute(k):null;
  const o={};
  const rs=g('data-reply-selector');   if (rs) o.replySelector=rs;
  const cs=g('data-confirm-selector'); if (cs) o.confirmSelector=cs;
  const ci=g('data-chat-input');       if (ci) o.chatInputSelector=ci;
  const sd=g('data-send');             if (sd) o.sendSelector=sd;
  const t=Number(g('data-reply-timeout-ms'));
  if (Number.isFinite(t) && t>=5000) o.replyTimeoutMs=t;
  return o;
}
const attrOf=(n,k)=>(n&&typeof n.getAttribute==='function')?(n.getAttribute(k)||''):'';
const labelOf=n=>((n&&n.placeholder||'')+' '+attrOf(n,'aria-label')).trim();
export const buttonLabel=n=>((n&&n.textContent||'')+' '+attrOf(n,'aria-label')+' '+attrOf(n,'title')).trim();
const isTextarea=n=>String((n&&n.tagName)||'').toUpperCase()==='TEXTAREA';
function blocked(n){ return !!(n&&n.closest && (n.closest(PANEL)||n.closest(DIALOG))); }
export function pickReplyNodes(nodes, baseline){
  return [...nodes].filter(n=>!baseline.has(n));
}
export function isTurnActive(input){
  const bar=input&&input.closest&&input.closest('[data-turn-active]');
  return !!bar && attrOf(bar,'data-turn-active')==='true';
}
function containersFor(input, scope){
  const out=[];
  const form=input.closest&&input.closest('form'); if (form) out.push(form);
  let p=input.parentElement;
  for (let d=0; d<3 && p; d++){ out.push(p); p=p.parentElement; }
  out.push(scope);
  return out;
}
function findSendFor(input, scope){
  for (const c of containersFor(input, scope)){
    if (!c || typeof c.querySelectorAll!=='function') continue;
    const btns=[...c.querySelectorAll('button')].filter(b=>!blocked(b) && !BLOCK_RE.test(buttonLabel(b)));
    const named=btns.find(b=>SEND_RE.test(buttonLabel(b)));
    if (named) return named;
    if (btns.length===1 && btns[0].type==='submit') return btns[0];
  }
  return null;
}
function queryIn(scope, doc, sel){
  if (scope && typeof scope.querySelector==='function'){ const n=scope.querySelector(sel); if (n) return n; }
  if (doc && typeof doc.querySelector==='function') return doc.querySelector(sel);
  return null;
}
export function findChatControls(doc, root, opts={}){
  const scope=root||doc;
  if (opts.chatInputSelector && opts.sendSelector){
    const i=queryIn(scope, doc, opts.chatInputSelector), b=queryIn(scope, doc, opts.sendSelector);
    if (i && b && !blocked(i) && !blocked(b) && !BLOCK_RE.test(buttonLabel(b))) return { input:i, send:b };
  }
  const usable=[...scope.querySelectorAll('input,textarea')].filter(i=>{
    if (blocked(i)) return false;
    const type=String(attrOf(i,'type')||i.type||'text').toLowerCase();
    if (NON_TEXT.has(type)) return false;
    return isTextarea(i) || type==='text' || type==='search';
  });
  const ranked=[
    ...usable.filter(i=>isTextarea(i) && MESSAGE_RE.test(labelOf(i))),
    ...usable.filter(isTextarea),
    ...usable.filter(i=>MESSAGE_RE.test(labelOf(i))),
  ];
  const seen=new Set();
  for (const input of ranked){
    if (seen.has(input)) continue; seen.add(input);
    const send=findSendFor(input, scope);
    if (send) return { input, send };
  }
  return null;   // fail closed: never guess a booking form
}
export function mountConvo(root, { doc=globalThis.document, win=globalThis.window, opts={} } = {}){
  if (!root || !doc || root.dataset.vvConvoMounted) return null;
  root.dataset.vvConvoMounted='1';
  const SR = win && (win.SpeechRecognition || win.webkitSpeechRecognition);
  const replyTimeoutMs = opts.replyTimeoutMs || 60000;
  const replySelector = opts.replySelector || DEFAULT_REPLY_SELECTOR;
  const confirmSelector = opts.confirmSelector || DEFAULT_CONFIRM_SELECTOR;
  const status=el(doc,'p',{ role:'status','aria-live':'polite', text:'Conversation mode is off. Turn it on to talk hands-free; you can interrupt at any time.' });
  const langSel=el(doc,'select',{ 'aria-label':'Conversation language' },
    el(doc,'option',{ value:'en-IN', text:'English (India)' }), el(doc,'option',{ value:'hi-IN', text:'हिन्दी (भारत)' }));
  const sensSel=el(doc,'select',{ 'aria-label':'Barge-in sensitivity' },
    el(doc,'option',{ value:'0.09', text:'Low (noisy room)' }), el(doc,'option',{ value:'0.06', selected:true, text:'Normal' }), el(doc,'option',{ value:'0.04', text:'High (quiet + headphones)' }));
  const toggle=el(doc,'button',{ type:'button', text:'🎙 Start conversation' });
  const panel=el(doc,'details',{ class:'voxvow-convo', style:'margin:0.75rem 0' },
    el(doc,'summary',{ text:'Full-duplex conversation (talk & interrupt)' }),
    el(doc,'div',{}, toggle, langSel, sensSel), status,
    el(doc,'p',{ text:'Headphones recommended (prevents the assistant hearing itself). Bookings still require your physical Confirm on the card. Speech recognition uses the browser vendor service.' }));
  root.append(panel);
  let mic=null, ctx=null, analyser=null, raf=0, rec=null, recBackoff=0, enabled=false;
  let ttsActive=false, ttsStartedAt=0, queue=[], speaking=false, currentGen=0;
  let replyWatch=null, dialogWatch=null, turnWatch=null, settleTimer=0, idleTimer=0, speakToken=0, lastBargeAt=-1e9;
  const replyBuf=new Map();
  const vad=createVad({ threshold:parseFloat(sensSel.value) });
  sensSel.addEventListener('change',()=>{ vad.setThreshold(parseFloat(sensSel.value)); });
  const proto=createProtocol({ onEvent:(e)=>{
    if (e.type==='status') status.textContent=e.text;
    if (e.type==='send') doSend(e.text, e.gen);
    if (e.type==='speak') speak(e.text, e.gen);
    if (e.type==='stopSpeech') stopSpeech();
  }});
  const scopeOf=()=>doc.querySelector('#assistant,[data-assistant]')||root;
  const nodesOf=(scope)=>[...scope.querySelectorAll(replySelector)].filter(n=>!blocked(n));
  function doSend(text, gen){
    const c=findChatControls(doc, scopeOf(), opts);
    if (!c){ status.textContent='Could not identify the chat box safely — conversation off. Typing still works. Set data-chat-input and data-send on the convo marker.'; proto.disable(); cleanup(); return; }
    currentGen=gen; replyBuf.set(gen,'');
    const baseline=new Set(nodesOf(scopeOf()));
    const fire=()=>{
      if (!enabled || currentGen!==gen) return;
      c.input.value=text; c.input.dispatchEvent(new Event('input',{bubbles:true}));
      c.send.click();
      watchReply(gen, baseline, c.input);
    };
    if (isTurnActive(c.input)){
      status.textContent='Finishing the current turn, then sending your new request…';
      if (idleTimer) win.clearInterval(idleTimer);
      let waited=0;
      idleTimer=win.setInterval(()=>{
        waited+=250;
        if (!enabled || currentGen!==gen){ win.clearInterval(idleTimer); idleTimer=0; return; }
        if (!isTurnActive(c.input)){ win.clearInterval(idleTimer); idleTimer=0; fire(); }
        else if (waited>replyTimeoutMs){ win.clearInterval(idleTimer); idleTimer=0; status.textContent='The previous turn is still running — try again in a moment.'; }
      }, 250);
    } else fire();
  }
  function watchReply(gen, baseline, input){
    replyWatch?.disconnect(); turnWatch?.disconnect();
    if (settleTimer){ win.clearInterval(settleTimer); settleTimer=0; }
    const scope=scopeOf();
    let sawActive=isTurnActive(input);
    const grab=()=>{
      const fresh=pickReplyNodes(nodesOf(scope), baseline);
      const last=fresh[fresh.length-1];
      if (last){ const txt=last.textContent||''; if (txt && txt!==replyBuf.get(gen)){ replyBuf.set(gen,txt); proto.replyText(gen,txt); } return true; }
      return false;
    };
    const finish=()=>{
      if (currentGen!==gen) return;
      grab();
      proto.replyEnd(gen, replyBuf.get(gen)||'');
      if (!replyBuf.get(gen)) status.textContent='No reply text detected — set data-reply-selector on the convo marker.';
      if (settleTimer){ win.clearInterval(settleTimer); settleTimer=0; }
      turnWatch?.disconnect(); turnWatch=null;
    };
    replyWatch=new win.MutationObserver(()=>grab());
    replyWatch.observe(scope,{ childList:true, subtree:true, characterData:true });
    const bar=input&&input.closest&&input.closest('[data-turn-active]');
    if (bar){
      turnWatch=new win.MutationObserver(()=>{
        const active=attrOf(bar,'data-turn-active')==='true';
        if (active){ sawActive=true; return; }
        if (sawActive && currentGen===gen) finish();
      });
      turnWatch.observe(bar,{ attributes:true, attributeFilter:['data-turn-active'] });
    }
    const maxTicks=Math.ceil(replyTimeoutMs/500);
    let ticks=0;
    settleTimer=win.setInterval(()=>{
      ticks++;
      if (proto.state!=='thinking' && proto.state!=='speaking'){ win.clearInterval(settleTimer); settleTimer=0; return; }
      if (grab() && ticks>=3 && proto.state==='speaking' && !speaking && queue.length===0 && !isTurnActive(input)){ finish(); return; }
      if (ticks>maxTicks) finish();
    }, 500);
  }
  function speak(text, gen){ if (!win.speechSynthesis) return; queue.push({ text, gen }); pump(); }
  function pump(){
    if (speaking || !queue.length) return;
    const { text, gen } = queue.shift();
    if (gen!==currentGen && proto.state!=='paused') return pump();
    const token=++speakToken;
    try{
      const u=new win.SpeechSynthesisUtterance(text);
      u.lang=langSel.value;
      const v=(win.speechSynthesis.getVoices()||[]).find(v=>v.lang===u.lang); if (v) u.voice=v;
      u.onstart=()=>{ if (token!==speakToken) return; ttsActive=true; ttsStartedAt=performance.now(); };
      const finish=()=>{ if (token!==speakToken) return; ttsActive=false; speaking=false; if (queue.length) pump(); else proto.speechDone(); };
      u.onend=finish; u.onerror=finish;
      speaking=true; win.speechSynthesis.speak(u);
    }catch{ speaking=false; ttsActive=false; proto.speechDone(); }
  }
  function stopSpeech(){ queue=[]; speakToken++; try{ win.speechSynthesis?.cancel(); }catch{} speaking=false; ttsActive=false; }
  function startStt(){
    if (!SR){ status.textContent='Speech recognition is not supported in this browser — typing fallback stays available.'; proto.disable(); cleanup(); return; }
    rec=new SR(); rec.lang=langSel.value; rec.continuous=true; rec.interimResults=true;
    rec.onresult=(ev)=>{
      for (let i=ev.resultIndex;i<ev.results.length;i++){
        const r=ev.results[i]; if (!r.isFinal) continue;
        if (!shouldAcceptTranscript({ ttsActive, now:performance.now(), lastBargeAt, vadSpeech:vad.speech })) continue;
        recBackoff=0; proto.userFinal(r[0].transcript);
      }
    };
    rec.onend=()=>{ if (enabled){ recBackoff=Math.min(2000, recBackoff?recBackoff*2:250); win.setTimeout(()=>{ try{ rec.start(); }catch{} }, recBackoff); } };
    rec.onerror=(ev)=>{ if (ev.error==='not-allowed'||ev.error==='service-not-allowed'){ status.textContent='Microphone permission denied — conversation off.'; proto.disable(); cleanup(); } };
    try{ rec.start(); }catch{}
  }
  async function startMic(){
    mic=await win.navigator.mediaDevices.getUserMedia({ audio:{ echoCancellation:true, noiseSuppression:true, autoGainControl:true } });
    ctx=new (win.AudioContext||win.webkitAudioContext)();
    const src=ctx.createMediaStreamSource(mic); analyser=ctx.createAnalyser(); analyser.fftSize=1024; src.connect(analyser);
    const buf=new Float32Array(analyser.fftSize);
    const loop=()=>{ if (!enabled) return;
      analyser.getFloatTimeDomainData(buf);
      let s=0; for (let i=0;i<buf.length;i++) s+=buf[i]*buf[i];
      const r=vad.feed(Math.sqrt(s/buf.length), performance.now(), { ttsActive, ttsStartedAt });
      if (r.onset){ lastBargeAt=performance.now(); proto.bargeIn(); }
      raf=win.requestAnimationFrame(loop);
    };
    raf=win.requestAnimationFrame(loop);
  }
  function watchDialogs(){
    const check=()=>{
      const open=[...doc.querySelectorAll(confirmSelector)].some(n=>!blocked(n)&&isVisible(n));
      if (open && proto.state!=='paused' && proto.state!=='off') proto.dialogOpen();
      else if (!open && proto.state==='paused') proto.dialogClose();
    };
    dialogWatch=new win.MutationObserver(check);
    dialogWatch.observe(doc.body,{ childList:true, subtree:true, attributes:true, attributeFilter:['open','style','class','hidden'] });
    check();
  }
  function cleanup(){
    enabled=false; toggle.textContent='🎙 Start conversation';
    win.cancelAnimationFrame(raf); raf=0;
    if (settleTimer){ win.clearInterval(settleTimer); settleTimer=0; }
    if (idleTimer){ win.clearInterval(idleTimer); idleTimer=0; }
    try{ rec?.stop(); }catch{} rec=null;
    stopSpeech();
    mic?.getTracks().forEach(t=>t.stop()); mic=null;
    try{ ctx?.close(); }catch{} ctx=null; analyser=null;
    replyWatch?.disconnect(); replyWatch=null;
    turnWatch?.disconnect(); turnWatch=null;
    dialogWatch?.disconnect(); dialogWatch=null;
    vad.reset();
  }
  toggle.addEventListener('click', async ()=>{
    if (enabled){ proto.disable(); cleanup(); return; }
    try{
      enabled=true; toggle.textContent='⏹ Stop conversation';
      proto.enable(); startStt(); watchDialogs(); await startMic();
    }catch{ status.textContent='Microphone unavailable — conversation off. Typing still works.'; proto.disable(); cleanup(); }
  });
  langSel.addEventListener('change',()=>{ if (rec){ try{ rec.stop(); }catch{} } });
  win?.addEventListener?.('pagehide', ()=>{ proto.disable(); cleanup(); });
  return { panel, proto, vad };
}
function autoMount(){
  if (typeof document==='undefined') return;
  const marker=document.querySelector('[data-voxvow-convo]');
  const assistant=document.querySelector('#assistant,[data-assistant]');
  const host=assistant||marker;
  if (!host || host.dataset.vvConvoMounted) return;
  if (!assistant && !(marker && marker.getAttribute('data-chat-input'))) return;
  const opts={ ...readOptsFromHost(host), ...readOptsFromHost(marker) };
  try{ mountConvo(host, { opts }); }catch{}
}
if (typeof document!=='undefined'){
  if (document.readyState==='loading') document.addEventListener('DOMContentLoaded', autoMount);
  else autoMount();
}
