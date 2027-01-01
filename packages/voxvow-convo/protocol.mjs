// Full-duplex conversation protocol. Pure logic; adapters live in index.mjs.
// States: off | listening | thinking | speaking | paused (confirmation card open).
// Barge-in cancels speech, marks the generation stale, suppresses its reply.
// Never emits anything that clicks a confirmation; paused ignores transcripts.
export function splitSentences(text){
  const src=String(text||'');
  const done=[]; let end=0;
  const re=/[\s\S]*?[.!?।](?=\s|$)/g; let m;
  while ((m=re.exec(src))!==null){
    const s=m[0].trim(); if (s) done.push(s);
    end=re.lastIndex;                       // capture BEFORE exec() resets lastIndex to 0
    if (m.index===re.lastIndex) re.lastIndex++;
  }
  return { done, rest: src.slice(end) };
}
export function nextBackoff(prev){ return Math.min(2000, prev ? prev*2 : 250); }
// Accept a final STT transcript unless it is probably the assistant hearing itself.
// Real mic energy (VAD speech) or a recent barge-in always wins.
export const BARGE_WINDOW_MS = 4000;
export function shouldAcceptTranscript({ ttsActive=false, now=0, lastBargeAt=-1e9, vadSpeech=false, windowMs=BARGE_WINDOW_MS } = {}){
  if (!ttsActive) return true;
  if (vadSpeech) return true;
  return (now - lastBargeAt) <= windowMs;
}
export function createProtocol({ onEvent=()=>{} } = {}){
  let state='off', gen=0, spoken=0, pending=null;
  const emit=e=>{ try{ onEvent(e); }catch{} };
  const setStatus=s=>emit({ type:'status', state, text:s });
  function stale(){ gen++; spoken=0; emit({ type:'stopSpeech' }); }
  function send(t){ gen++; spoken=0; pending=null; state='thinking'; emit({ type:'send', text:t, gen }); setStatus('Thinking…'); }
  function flushPending(){ if (!pending) return false; const t=pending; pending=null; send(t); return true; }
  return {
    get state(){ return state; },
    enable(){ if (state!=='off') return; state='listening'; gen++; spoken=0; pending=null; setStatus('Listening — speak anytime, interrupt anytime.'); },
    disable(){ if (state==='off') return; state='off'; stale(); pending=null; setStatus('Conversation off.'); },
    userFinal(text){
      const t=String(text||'').trim(); if (!t || state==='off') return;
      if (state==='paused'){ setStatus('A confirmation card is open — press Confirm or Cancel on the card.'); return; }
      if (state==='speaking'){ stale(); state='listening'; }
      if (state==='thinking'){ pending=t; setStatus('Heard you — finishing, then taking your new request.'); return; }
      send(t);
    },
    replyText(g, fullText){
      if (state==='off' || g!==gen || state==='paused') return;
      const { done } = splitSentences(fullText);
      const fresh = done.slice(spoken);
      if (fresh.length){
        state='speaking'; spoken=done.length;
        for (const s of fresh) emit({ type:'speak', text:s, gen:g });
      }
    },
    replyEnd(g, fullText){
      if (g!==gen){ emit({ type:'suppressed', gen:g }); return; }
      if (state==='off') return;
      const { done, rest } = splitSentences(fullText);
      for (const s of done.slice(spoken)) emit({ type:'speak', text:s, gen:g });
      if (rest.trim()) emit({ type:'speak', text:rest.trim(), gen:g });
      spoken = done.length + (rest.trim()?1:0);
      if (flushPending()) return;
      state='listening'; setStatus('Listening…');
    },
    bargeIn(){
      if (state!=='thinking' && state!=='speaking') return;
      stale(); state='listening'; setStatus('Interrupted — listening.');
    },
    speechDone(){
      if (state!=='speaking') return;
      if (flushPending()) return;
      state='listening'; setStatus('Listening…');
    },
    dialogOpen(){
      if (state==='off'||state==='paused') return;
      stale(); state='paused';
      emit({ type:'speak', text:'Please review the card on screen and press Confirm or Cancel. I will wait.', gen });
      setStatus('Waiting for your physical confirmation on the card.');
    },
    dialogClose(){ if (state!=='paused') return; state='listening'; setStatus('Card closed — listening.'); },
  };
}
