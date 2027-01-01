import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createProtocol, splitSentences, nextBackoff, shouldAcceptTranscript } from '../protocol.mjs';
import { createVad } from '../vad.mjs';
import { findChatControls, readOptsFromHost, buttonLabel, pickReplyNodes, isTurnActive,
         DEFAULT_REPLY_SELECTOR, DEFAULT_CONFIRM_SELECTOR } from '../index.mjs';
function mk(){ const events=[]; const p=createProtocol({ onEvent:e=>events.push(e) }); return { p, events, of:t=>events.filter(e=>e.type===t) }; }
function stub(tag, o={}){
  const { label='', placeholder='', title='', type='text', panel=false, dialog=false, text='', parent=null } = o;
  return { tagName:tag, type, placeholder, textContent:text, parentElement:parent,
    getAttribute:k=> k==='aria-label'?label:(k==='type'?type:(k==='title'?title:null)),
    closest:sel=>{
      if (/voxvow-/.test(sel)) return panel?{}:null;
      if (/dialog/.test(sel)) return dialog?{}:null;
      return null;
    } };
}
test('splitSentences splits latin and danda, keeps remainder', () => {
  const { done, rest } = splitSentences('Hello there. Namaste। More to come');
  assert.deepEqual(done, ['Hello there.','Namaste।']); assert.equal(rest.trim(), 'More to come');
});
test('splitSentences emits nothing for partial sentence', () => {
  assert.deepEqual(splitSentences('still typing').done, []);
});
test('splitSentences remainder excludes complete sentences (no lastIndex reset bug)', () => {
  const { done, rest } = splitSentences('One. Tail');
  assert.deepEqual(done, ['One.']); assert.equal(rest.trim(), 'Tail');
});
test('splitSentences handles empty and undefined input', () => {
  assert.deepEqual(splitSentences(''), { done:[], rest:'' });
  assert.deepEqual(splitSentences(undefined), { done:[], rest:'' });
});
test('backoff doubles from 250 and caps at 2000', () => {
  let b=0; const seq=[]; for (let i=0;i<5;i++){ b=nextBackoff(b); seq.push(b); }
  assert.deepEqual(seq, [250,500,1000,2000,2000]);
});
test('enable enters listening; disable stops speech', () => {
  const { p, of } = mk(); p.enable(); assert.equal(p.state,'listening');
  p.userFinal('hi'); const g=of('send')[0].gen; p.replyText(g,'One. Two.'); p.disable();
  assert.equal(p.state,'off'); assert.ok(of('stopSpeech').length>=1);
});
test('userFinal sends and enters thinking', () => {
  const { p, of } = mk(); p.enable(); p.userFinal('book a slot');
  assert.equal(p.state,'thinking'); assert.equal(of('send')[0].text,'book a slot');
});
test('replyText speaks each new complete sentence exactly once', () => {
  const { p, of } = mk(); p.enable(); p.userFinal('hi'); const g=of('send')[0].gen;
  p.replyText(g,'One. '); p.replyText(g,'One. Two. ');
  assert.deepEqual(of('speak').map(e=>e.text), ['One.','Two.']);
});
test('replyEnd speaks remainder and returns to listening', () => {
  const { p, of } = mk(); p.enable(); p.userFinal('hi'); const g=of('send')[0].gen;
  p.replyText(g,'One. '); p.replyEnd(g,'One. Tail');
  assert.deepEqual(of('speak').map(e=>e.text), ['One.','Tail']); assert.equal(p.state,'listening');
});
test('barge-in during speaking stops speech and suppresses stale reply text', () => {
  const { p, of } = mk(); p.enable(); p.userFinal('hi'); const g=of('send')[0].gen;
  p.replyText(g,'One. '); p.bargeIn();
  assert.equal(p.state,'listening'); assert.ok(of('stopSpeech').length>=1);
  const before=of('speak').length; p.replyText(g,'One. Two. Three.');
  assert.equal(of('speak').length, before);
});
test('barge-in during thinking suppresses the whole stale reply', () => {
  const { p, of } = mk(); p.enable(); p.userFinal('hi'); const g=of('send')[0].gen;
  p.bargeIn(); p.replyEnd(g,'Old answer. Done.');
  assert.equal(of('speak').length, 0); assert.ok(of('suppressed').length>=1);
});
test('userFinal while speaking barges in then sends the interruption', () => {
  const { p, of } = mk(); p.enable(); p.userFinal('hi'); const g=of('send')[0].gen;
  p.replyText(g,'Long story. '); p.userFinal('actually stop');
  assert.ok(of('stopSpeech').length>=1);
  const sends=of('send'); assert.equal(sends[sends.length-1].text,'actually stop'); assert.notEqual(sends[sends.length-1].gen, g);
});
test('pending transcript during thinking is latest-wins and flushed on replyEnd', () => {
  const { p, of } = mk(); p.enable(); p.userFinal('first'); const g=of('send')[0].gen;
  p.userFinal('second'); p.userFinal('third'); p.replyEnd(g,'Done.');
  const sends=of('send'); assert.equal(sends.length,2); assert.equal(sends[1].text,'third');
});
test('a new send clears stale pending (no ghost request after barge-in)', () => {
  const { p, of } = mk(); p.enable(); p.userFinal('first');
  p.userFinal('ghost'); p.bargeIn(); p.userFinal('real');
  const g2=of('send')[1].gen; p.replyEnd(g2,'Ok.');
  assert.deepEqual(of('send').map(e=>e.text), ['first','real']);
});
test('speechDone flushes pending instead of stranding the speaking state', () => {
  const { p, of } = mk(); p.enable(); p.userFinal('a'); const g=of('send')[0].gen;
  p.userFinal('b'); p.replyText(g,'One.'); p.speechDone();
  assert.equal(p.state,'thinking'); assert.deepEqual(of('send').map(e=>e.text), ['a','b']);
});
test('dialogOpen pauses, stops speech, and ignores transcripts', () => {
  const { p, of } = mk(); p.enable(); p.userFinal('book'); p.dialogOpen();
  assert.equal(p.state,'paused'); assert.ok(of('stopSpeech').length>=1);
  const sends=of('send').length; p.userFinal('yes confirm'); assert.equal(of('send').length, sends);
});
test('dialogClose resumes listening and next transcript sends', () => {
  const { p, of } = mk(); p.enable(); p.userFinal('book'); p.dialogOpen(); p.dialogClose();
  assert.equal(p.state,'listening'); p.userFinal('next question');
  assert.equal(of('send').length, 2);
});
test('disabled protocol ignores finals and replies', () => {
  const { p, of } = mk(); p.enable(); p.disable(); p.userFinal('hello'); p.replyText(99,'Hi.');
  assert.equal(of('send').length, 0); assert.equal(of('speak').length, 0);
});
test('vad onset needs sustained speech; offset needs hangover', () => {
  const v=createVad({ threshold:0.06, onsetMs:280, hangoverMs:400 });
  assert.equal(v.feed(0.2,0).onset, false);
  assert.equal(v.feed(0.2,200).onset, false);
  assert.equal(v.feed(0.2,300).onset, true);
  assert.equal(v.feed(0.0,400).offset, false);
  assert.equal(v.feed(0.0,800).offset, true);
});
test('vad echo guard: TTS raises threshold and blocks the first 250ms', () => {
  const v=createVad({ threshold:0.06, onsetMs:280, ttsMultiplier:2.2, ttsGuardMs:250 });
  const tts={ ttsActive:true, ttsStartedAt:1000 };
  assert.equal(v.feed(0.10,1100,tts).onset, false);
  assert.equal(v.feed(0.10,1400,tts).onset, false);
  assert.equal(v.feed(0.20,1400,tts).onset, false);
  assert.equal(v.feed(0.20,1700,tts).onset, true);
});
test('vad threshold readable/settable; invalid ignored; onset needs sustained frames', () => {
  const v=createVad({ threshold:0.06, onsetMs:280 });
  assert.equal(v.threshold, 0.06);
  v.setThreshold(0.20); assert.equal(v.threshold, 0.20);
  assert.equal(v.feed(0.10,0).onset, false);
  assert.equal(v.feed(0.30,300).onset, false);
  assert.equal(v.feed(0.30,600).onset, true);
  v.threshold='bad'; assert.equal(v.threshold, 0.20);
  v.threshold=0;     assert.equal(v.threshold, 0.20);
});
test('findChatControls skips panel/dialog/password inputs and confirm buttons', () => {
  const pw=stub('INPUT',{ type:'password', label:'NVIDIA key' });
  const filter=stub('INPUT',{ type:'search', placeholder:'Filter models…', panel:true });
  const inDialog=stub('INPUT',{ placeholder:'Message', dialog:true });
  const chat=stub('TEXTAREA',{ placeholder:'Type your message' });
  const confirm=stub('BUTTON',{ text:'Confirm booking' });
  const send=stub('BUTTON',{ label:'Send message', text:'Send' });
  const doc={ querySelectorAll:sel=> sel.includes('input') ? [pw,filter,inDialog,chat] : [confirm,send] };
  const c=findChatControls(doc);
  assert.equal(c.input, chat); assert.equal(c.send, send);
});
test('findChatControls returns null when only non-text inputs exist', () => {
  const pw=stub('INPUT',{ type:'password' });
  const doc={ querySelectorAll:sel=> sel.includes('input') ? [pw] : [stub('BUTTON',{ text:'Send' })] };
  assert.equal(findChatControls(doc), null);
});
test('findChatControls never grabs a booking form field or an irreversible button', () => {
  const name=stub('INPUT',{ placeholder:'Your name' });
  const email=stub('INPUT',{ type:'email', placeholder:'Email' });
  const book=stub('BUTTON',{ text:'Book slot', type:'submit' });
  const doc={ querySelectorAll:sel=> sel.includes('input') ? [name,email] : [book] };
  assert.equal(findChatControls(doc), null);
});
test('findChatControls honours explicit input and send selectors', () => {
  const chat=stub('TEXTAREA',{ placeholder:'x' });
  const send=stub('BUTTON',{ text:'Go' });
  const doc={ querySelector:s=> s==='#chat'?chat:(s==='#send'?send:null), querySelectorAll:()=>[] };
  const c=findChatControls(doc, null, { chatInputSelector:'#chat', sendSelector:'#send' });
  assert.equal(c.input, chat); assert.equal(c.send, send);
});
test('shouldAcceptTranscript drops assistant echo while it speaks', () => {
  assert.equal(shouldAcceptTranscript({ ttsActive:false, now:1000 }), true);
  assert.equal(shouldAcceptTranscript({ ttsActive:true, now:10000, lastBargeAt:-1e9 }), false);
});
test('shouldAcceptTranscript accepts on real VAD speech or a recent barge-in', () => {
  assert.equal(shouldAcceptTranscript({ ttsActive:true, now:10000, lastBargeAt:9000 }), true);
  assert.equal(shouldAcceptTranscript({ ttsActive:true, now:10000, lastBargeAt:-1e9, vadSpeech:true }), true);
  assert.equal(shouldAcceptTranscript({ ttsActive:true, now:10000, lastBargeAt:1000 }), false);
});
test('readOptsFromHost maps data attributes and validates the timeout', () => {
  const map={ 'data-reply-selector':'.a', 'data-confirm-selector':'dialog[open]', 'data-chat-input':'#c', 'data-send':'#s', 'data-reply-timeout-ms':'90000' };
  const host={ getAttribute:k=>map[k]??null };
  assert.deepEqual(readOptsFromHost(host), { replySelector:'.a', confirmSelector:'dialog[open]', chatInputSelector:'#c', sendSelector:'#s', replyTimeoutMs:90000 });
  assert.deepEqual(readOptsFromHost({ getAttribute:()=>null }), {});
  assert.deepEqual(readOptsFromHost({ getAttribute:k=>k==='data-reply-timeout-ms'?'10':null }), {});
});
test('buttonLabel reads text, aria-label and title (runtime Send button has no aria-label)', () => {
  assert.equal(buttonLabel(stub('BUTTON',{ text:'Send' })), 'Send');
  assert.equal(buttonLabel(stub('BUTTON',{ text:'', label:'Send message' })), 'Send message');
  assert.equal(buttonLabel(stub('BUTTON',{ text:'', title:'Send a new request' })), 'Send a new request');
});
test('findChatControls finds the runtime input and Send button beside a mic button', () => {
  const mic=stub('BUTTON',{ text:'🎙' });
  const send=stub('BUTTON',{ text:'Send', type:'submit' });
  const bar={ querySelectorAll:()=>[mic,send], parentElement:null };
  const input=stub('INPUT',{ placeholder:'Type a request…', parent:bar });
  const doc={ querySelectorAll:sel=> sel.includes('input') ? [input] : [mic,send] };
  const c=findChatControls(doc);
  assert.equal(c.input, input); assert.equal(c.send, send);
});
test('explicit selectors still work while the turn button reads Update', () => {
  const input=stub('INPUT',{ placeholder:'Add guidance while the agents work…' });
  const update=stub('BUTTON',{ text:'Update', type:'submit' });
  const doc={ querySelector:s=> s==='#ns-input'?input:(s==='#ns-send'?update:null), querySelectorAll:()=>[] };
  const c=findChatControls(doc, null, { chatInputSelector:'#ns-input', sendSelector:'#ns-send' });
  assert.equal(c.send, update);
});
test('explicit selectors reject elements inside our panels or dialogs', () => {
  const input=stub('INPUT',{ panel:true });
  const send=stub('BUTTON',{ text:'Send' });
  const doc={ querySelector:s=> s==='#i'?input:(s==='#s'?send:null), querySelectorAll:()=>[] };
  assert.equal(findChatControls(doc, null, { chatInputSelector:'#i', sendSelector:'#s' }), null);
});
test('pickReplyNodes excludes the pre-existing welcome/previous bubbles', () => {
  const welcome={}, older={}, fresh={};
  const baseline=new Set([welcome, older]);
  assert.deepEqual(pickReplyNodes([welcome, older, fresh], baseline), [fresh]);
  assert.deepEqual(pickReplyNodes([welcome], baseline), []);
});
test('isTurnActive reads the closest data-turn-active flag', () => {
  const bar=v=>({ getAttribute:k=>k==='data-turn-active'?v:null });
  const mkInput=v=>({ closest:sel=> sel==='[data-turn-active]' ? bar(v) : null });
  assert.equal(isTurnActive(mkInput('true')), true);
  assert.equal(isTurnActive(mkInput('false')), false);
  assert.equal(isTurnActive({ closest:()=>null }), false);
});
test('default reply selector covers the runtime bot message class', () => {
  assert.ok(DEFAULT_REPLY_SELECTOR.includes('.ns-msg.bot'));
});
test('default confirm selector covers the runtime confirm card action', () => {
  assert.ok(DEFAULT_CONFIRM_SELECTOR.includes('[data-act="confirm"]'));
});
