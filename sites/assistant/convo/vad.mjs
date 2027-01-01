// Energy VAD with echo guard. Pure: feed RMS frames with timestamps; no DOM.
export function createVad({ threshold=0.06, onsetMs=280, hangoverMs=400, ttsMultiplier=2.2, ttsGuardMs=250 } = {}){
  let thr=threshold, aboveSince=null, belowSince=null, speech=false;
  function clear(){ aboveSince=null; belowSince=null; speech=false; }
  return {
    get speech(){ return speech; },
    get threshold(){ return thr; },
    set threshold(v){ const n=Number(v); if (Number.isFinite(n) && n>0){ thr=n; clear(); } },
    setThreshold(v){ this.threshold=v; },
    feed(rms, t, { ttsActive=false, ttsStartedAt=0 } = {}){
      const eff = ttsActive ? thr*ttsMultiplier : thr;
      const guarded = ttsActive && (t - ttsStartedAt) < ttsGuardMs;
      const above = !guarded && rms >= eff;
      let onset=false, offset=false;
      if (above){
        belowSince=null;
        if (aboveSince===null) aboveSince=t;
        if (!speech && t-aboveSince>=onsetMs){ speech=true; onset=true; }
      } else {
        aboveSince=null;
        if (belowSince===null) belowSince=t;
        if (speech && t-belowSince>=hangoverMs){ speech=false; offset=true; }
      }
      return { speech, onset, offset };
    },
    reset(){ clear(); },
  };
}
