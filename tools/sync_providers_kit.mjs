// Syncs providers kit into each site (voice-kit pattern) so Pages deploy carries it.
// Usage: node tools/sync_providers_kit.mjs [--check]
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync } from 'node:fs';
const KIT='packages/voxvow-providers';
const FILES=['providers.mjs','vault.mjs','engine.mjs','ui.mjs','index.mjs'];
const SITES=['sites/creator','sites/brand','sites/dev'];
const SCRIPT='<script type="module" src="providers/index.mjs"></script>';
const MARKER='data-voxvow-providers';
const check=process.argv.includes('--check');
let drift=0;
for(const s of SITES){
  const dest=`${s}/providers`;
  if(check){
    for(const f of FILES){
      const a=`${KIT}/${f}`, b=`${dest}/${f}`;
      if(!existsSync(a)||!existsSync(b)||readFileSync(a,'utf8')!==readFileSync(b,'utf8')){ console.error(`DRIFT ${b}`); drift++; }
    }
    const html=readFileSync(`${s}/index.html`,'utf8');
    if(!html.includes(SCRIPT)||/voxvow-providers\/index\.mjs/.test(html)){ console.error(`DRIFT src in ${s}/index.html`); drift++; }
    continue;
  }
  mkdirSync(dest,{ recursive:true });
  for(const f of FILES){
    if(!existsSync(`${KIT}/${f}`)){ console.error(`MISSING ${KIT}/${f}`); process.exit(1); }
    copyFileSync(`${KIT}/${f}`,`${dest}/${f}`);
  }
  const idx=`${s}/index.html`;
  if(!existsSync(idx)){ console.error(`MISSING ${idx}`); process.exit(1); }
  let html=readFileSync(idx,'utf8');
  if(!/<\/body>/i.test(html)){ console.error(`No </body> in ${idx}; skipped.`); continue; }
  if(!existsSync(idx+'.bak')) copyFileSync(idx,idx+'.bak');
  html=html.replace(/<script type="module" src="[^"]*voxvow-providers\/index\.mjs"><\/script>\s*/g,'');
  if(!html.includes(MARKER)) html=html.replace(/<\/body>/i,`\n<div ${MARKER}></div>\n${SCRIPT}\n</body>`);
  else if(!html.includes(SCRIPT)) html=html.replace(/<\/body>/i,`\n${SCRIPT}\n</body>`);
  const esc=SCRIPT.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  html=html.replace(new RegExp(`(${esc}\\s*){2,}`,'g'),SCRIPT+'\n');
  writeFileSync(idx,html);
  console.log(`OK ${s}: kit synced, src=providers/index.mjs`);
}
if(check){ if(drift){ console.error(`${drift} drift(s). Run sync.`); process.exit(1); } console.log('SYNC CHECK OK'); }
else console.log('Done. Verify: grep -n "providers/index.mjs" sites/*/index.html');
