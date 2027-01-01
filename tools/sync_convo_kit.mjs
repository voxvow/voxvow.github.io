// Syncs the convo kit into each site (byte-idempotent) with runtime-pinned selectors.
// Usage: node tools/sync_convo_kit.mjs [--check]
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync } from 'node:fs';
const SRC='packages/voxvow-convo', DEST='convo', FILES=['protocol.mjs','vad.mjs','index.mjs'];
const SITES=['sites/creator','sites/brand','sites/dev'];
const TAG='<script type="module" src="convo/index.mjs"></script>';
const MARK='data-voxvow-convo';
const MARKTAG='<div data-voxvow-convo data-chat-input="#ns-input" data-send="#ns-send" data-reply-selector=".ns-msg.bot"></div>';
const check=process.argv.includes('--check');
let drift=0;
for (const s of SITES){
  const idx=`${s}/index.html`;
  if (!existsSync(idx)){ console.error(`MISSING ${idx}`); drift++; continue; }
  if (check){
    for (const f of FILES){
      const a=`${SRC}/${f}`, b=`${s}/${DEST}/${f}`;
      if (!existsSync(a)||!existsSync(b)||readFileSync(a,'utf8')!==readFileSync(b,'utf8')){ console.error(`DRIFT ${b}`); drift++; }
    }
    const html=readFileSync(idx,'utf8');
    if (html.split(TAG).length-1!==1){ console.error(`DRIFT convo script in ${idx}`); drift++; }
    if (html.split(MARKTAG).length-1!==1){ console.error(`DRIFT convo marker attrs in ${idx}`); drift++; }
    continue;
  }
  mkdirSync(`${s}/${DEST}`,{ recursive:true });
  for (const f of FILES){
    if (!existsSync(`${SRC}/${f}`)){ console.error(`MISSING ${SRC}/${f}`); process.exit(1); }
    copyFileSync(`${SRC}/${f}`, `${s}/${DEST}/${f}`);
  }
  let html=readFileSync(idx,'utf8');
  if (!existsSync(idx+'.bak')) copyFileSync(idx,idx+'.bak');
  html=html.replace(/<script type="module" src="([^"]*)"><\/script>[ \t]*\n?/g,(m,src)=>{
    if (!src.endsWith('convo/index.mjs')) return m;
    return src===`${DEST}/index.mjs` ? m : '';
  });
  const first=html.indexOf(TAG);
  if (first!==-1){ html=html.slice(0,first+TAG.length)+html.slice(first+TAG.length).split(TAG).join(''); }
  html=html.replace(/<div data-voxvow-convo[^>]*><\/div>/g, MARKTAG);
  const hasM=html.includes(MARK), hasS=html.includes(TAG);
  if (!hasM && !hasS) html=html.replace(/<\/body>/i,`\n${MARKTAG}\n${TAG}\n</body>`);
  else if (!hasM)     html=html.replace(/<\/body>/i,`\n${MARKTAG}\n</body>`);
  else if (!hasS)     html=html.replace(/<\/body>/i,`\n${TAG}\n</body>`);
  if (!html.endsWith('\n')) html+='\n';
  writeFileSync(idx,html);
  console.log(`OK ${s}: convo synced (default OFF, runtime selectors pinned)`);
}
if (check){ if (drift){ console.error(`${drift} drift(s).`); process.exit(1); } console.log('CONVO SYNC CHECK OK'); }
