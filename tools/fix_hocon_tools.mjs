// v2: adds missing website_* tools to agent tools arrays in SOURCE .hocon.
// Masked text is used ONLY for brace/bracket structure; content search uses RAW text.
// Driven by manifest + hocon (never by generated network shape).
// Modes: --dry-run (print plan, no writes) | default (patch, rebuild, verify, restore on fail).
import { readFileSync, writeFileSync, copyFileSync, existsSync, unlinkSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const BUILD = 'vendor/agentic-web/skills/agentify-website/scripts/build_network.mjs';
const SITES = [
  { hocon:'sites/creator/voxvow_creator.hocon', manifest:'sites/creator/agent-manifest.json' },
  { hocon:'sites/brand/voxvow_brand.hocon',     manifest:'sites/brand/agent-manifest.json' },
];
const DRY = process.argv.includes('--dry-run');
function opaqueRegions(src){
  const regs=[]; let i=0;
  while(i<src.length){
    if(src.startsWith('"""',i)){ let e=src.indexOf('"""',i+3); e=e<0?src.length:e+3; regs.push([i,e]); i=e; continue; }
    const c=src[i];
    if(c==='"'||c==="'"){ let j=i+1; while(j<src.length){ if(src[j]==='\\'){j+=2;continue;} if(src[j]===c){j++;break;} j++; } regs.push([i,j]); i=j; continue; }
    if(c==='#'||src.startsWith('//',i)){ let e=src.indexOf('\n',i); if(e<0)e=src.length; regs.push([i,e]); i=e; continue; }
    i++;
  }
  return regs;
}
function mask(src,regs){ const a=src.split(''); for(const [s,e] of regs) for(let k=s;k<e;k++) if(a[k]!=='\n') a[k]=' '; return a.join(''); }
function enclosingBlock(masked,idx){
  let depth=0,start=-1;
  for(let i=idx;i>=0;i--){ const ch=masked[i]; if(ch==='}')depth++; else if(ch==='{'){ if(depth===0){start=i;break;} depth--; } }
  if(start<0) return null;
  depth=0;
  for(let i=start;i<masked.length;i++){ const ch=masked[i]; if(ch==='{')depth++; else if(ch==='}'){ depth--; if(depth===0) return [start,i+1]; } }
  return null;
}
function matchingBracket(masked,open){ let d=0; for(let i=open;i<masked.length;i++){ const ch=masked[i]; if(ch==='[')d++; else if(ch===']'){ d--; if(d===0) return i; } } return -1; }
function itemsOf(inner){
  const out=[]; for(const m of inner.matchAll(/"([^"]+)"|([A-Za-z0-9_.:\/-]+)/g)){ const v=m[1]??m[2]; if(v) out.push(v); } return out;
}
function agentBlocks(raw,masked){
  const found=new Map();
  for(const m of raw.matchAll(/"?name"?\s*[:=]\s*"([^"]+)"/g)){
    const blk=enclosingBlock(masked,m.index); if(!blk) continue;
    const body=raw.slice(blk[0],blk[1]);
    if(!/"?instructions"?\s*[:=]/.test(body)) continue;
    if(!/"?tools"?\s*[:=]\s*\[/.test(body)) continue;
    if(!found.has(m[1])) found.set(m[1],{ name:m[1], start:blk[0], end:blk[1] });
  }
  return [...found.values()];
}
function toolsSpan(raw,masked,blk){
  const body=raw.slice(blk.start,blk.end);
  const tm=/"?tools"?\s*[:=]\s*\[/.exec(body); if(!tm) return null;
  const open=blk.start+tm.index+tm[0].length-1;
  const close=matchingBracket(masked,open); if(close<0) return null;
  return { open, close, inner:raw.slice(open+1,close) };
}
const backups=[];
try{
  for(const { hocon, manifest } of SITES){
    if(!existsSync(hocon)){ console.log(`WARN missing ${hocon} — skipped.`); continue; }
    const man=JSON.parse(readFileSync(manifest,'utf8'));
    const at=man.actions?.agentTools||{};
    const names=Array.isArray(at)?at.map(a=>typeof a==='string'?a:a.name):Object.keys(at);
    const website=new Set(names.map(n=>'website_'+n));
    const nets=Array.isArray(man.networks)?man.networks:Object.values(man.networks||{});
    const front=nets[0]?.front_man;
    const raw=readFileSync(hocon,'utf8');
    const masked=mask(raw,opaqueRegions(raw));
    const agents=agentBlocks(raw,masked);
    if(!agents.length){ console.error(`Cannot locate agent blocks in ${hocon}. Paste the hocon; no changes made.`); process.exit(2); }
    const edits=[]; const covered=new Set();
    for(const a of agents){
      const span=toolsSpan(raw,masked,a); if(!span){ console.error(`No tools array for ${a.name}. No changes.`); process.exit(2); }
      const existing=itemsOf(span.inner); existing.forEach(x=>covered.add(x));
      const body=raw.slice(a.start,a.end);
      const mentioned=[...new Set(body.match(/website_[a-z0-9_]+/g)||[])].filter(w=>website.has(w));
      const missing=mentioned.filter(w=>!existing.includes(w));
      if(missing.length){
        const add=missing.map(w=>`"${w}"`).join(', ');
        const innerTrim=span.inner.trim().replace(/,\s*$/,'');
        const newInner=innerTrim?`${innerTrim}, ${add}`:add;
        edits.push({ open:span.open, close:span.close, newInner });
        missing.forEach(w=>covered.add(w));
        console.log(`${hocon} ${a.name}: + ${missing.join(', ')}`);
      }
    }
    const leftover=[...website].filter(w=>!covered.has(w));
    if(leftover.length){
      const fa=agents.find(a=>a.name===front);
      if(!fa){ console.error(`Front agent ${front} not found for coverage. No changes.`); process.exit(2); }
      const span=toolsSpan(raw,masked,fa);
      const existing=itemsOf(span.inner);
      const add=leftover.filter(w=>!existing.includes(w)).map(w=>`"${w}"`).join(', ');
      if(add){
        const innerTrim=span.inner.trim().replace(/,\s*$/,'');
        edits.push({ open:span.open, close:span.close, newInner:innerTrim?`${innerTrim}, ${add}`:add });
        console.log(`${hocon} ${fa.name} (coverage): + ${add}`);
      }
    }
    if(!edits.length){ console.log(`OK ${hocon}: already complete.`); continue; }
    if(DRY){ console.log(`DRY-RUN ${hocon}: ${edits.length} edit(s) planned; nothing written.`); continue; }
    copyFileSync(hocon,hocon+'.bak'); backups.push(hocon);
    let text=raw;
    edits.sort((a,b)=>b.open-a.open);
    for(const e of edits) text=text.slice(0,e.open+1)+e.newInner+text.slice(e.close);
    writeFileSync(hocon,text);
  }
  if(DRY){ console.log('DRY-RUN complete.'); process.exit(0); }
  for(const { hocon, manifest } of SITES){
    if(!existsSync(hocon)) continue;
    execFileSync(process.execPath,[BUILD,hocon,'--manifest',manifest],{ stdio:'inherit' });
    execFileSync(process.execPath,[BUILD,hocon,'--manifest',manifest,'--check'],{ stdio:'inherit' });
  }
  console.log('FIX OK: sources patched, networks regenerated, --check green.');
}catch(err){
  for(const h of backups){ if(existsSync(h+'.bak')){ copyFileSync(h+'.bak',h); unlinkSync(h+'.bak'); } }
  console.error('FIX FAILED — backups restored, sources unchanged.', err?.message||err);
  process.exit(1);
}
