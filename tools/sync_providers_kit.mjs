// Syncs providers + shell kits into each site so Pages deploy carries them.
// Usage: node tools/sync_providers_kit.mjs [--check]
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync } from 'node:fs';
const KITS = [
  { src:'packages/voxvow-providers', dest:'providers', files:['providers.mjs','vault.mjs','engine.mjs','ui.mjs','index.mjs'],
    script:'<script type="module" src="providers/index.mjs"></script>', marker:'data-voxvow-providers', where:'end' },
  { src:'packages/voxvow-shell', dest:'shell', files:['auth.mjs','shell.mjs','index.mjs'],
    script:'<script type="module" src="shell/index.mjs"></script>', marker:'data-voxvow-shell', where:'start' },
];
const SITES = [
  { dir:'sites/creator', shellAttrs:'data-shell-hero="on"' },
  { dir:'sites/brand',   shellAttrs:'data-shell-hero="off"' },
  { dir:'sites/dev',     shellAttrs:'data-shell-hero="off" data-shell-auth="off"' },
];
const check=process.argv.includes('--check');
let drift=0;
for (const s of SITES){
  const idx=`${s.dir}/index.html`;
  if (check){
    for (const k of KITS){
      for (const f of k.files){
        const a=`${k.src}/${f}`, b=`${s.dir}/${k.dest}/${f}`;
        if (!existsSync(a)||!existsSync(b)||readFileSync(a,'utf8')!==readFileSync(b,'utf8')){ console.error(`DRIFT ${b}`); drift++; }
      }
    }
    const html=readFileSync(idx,'utf8');
    for (const k of KITS) if (!html.includes(k.script)){ console.error(`DRIFT script ${k.dest} in ${idx}`); drift++; }
    if (/voxvow-providers\/index\.mjs/.test(html)){ console.error(`DRIFT old providers src in ${idx}`); drift++; }
    if (!/name="viewport"/.test(html)){ console.error(`DRIFT viewport meta in ${idx}`); drift++; }
    continue;
  }
  if (!existsSync(idx)){ console.error(`MISSING ${idx}`); process.exit(1); }
  let html=readFileSync(idx,'utf8');
  if (!existsSync(idx+'.bak')) copyFileSync(idx,idx+'.bak');
  for (const k of KITS){
    mkdirSync(`${s.dir}/${k.dest}`,{ recursive:true });
    for (const f of k.files){
      if (!existsSync(`${k.src}/${f}`)){ console.error(`MISSING ${k.src}/${f}`); process.exit(1); }
      copyFileSync(`${k.src}/${f}`, `${s.dir}/${k.dest}/${f}`);
    }
    html=html.replace(new RegExp(`<script type="module" src="[^"]*${k.dest}/index\\.mjs"></script>\\s*`,'g'),'');
    if (k.where==='end'){
      if (!html.includes(k.marker)) html=html.replace(/<\/body>/i,`\n<div ${k.marker}></div>\n${k.script}\n</body>`);
      else if (!html.includes(k.script)) html=html.replace(/<\/body>/i,`\n${k.script}\n</body>`);
    } else {
      const tag = k.marker==='data-voxvow-shell' ? `<div ${k.marker} ${s.shellAttrs}></div>` : `<div ${k.marker}></div>`;
      if (!html.includes(k.marker)) html=html.replace(/<body[^>]*>/i,m=>`${m}\n${tag}\n${k.script}`);
      else if (!html.includes(k.script)) html=html.replace(/<body[^>]*>/i,m=>`${m}\n${k.script}`);
    }
  }
  if (!/name="viewport"/.test(html)) html=html.replace(/<head[^>]*>/i,m=>`${m}\n<meta name="viewport" content="width=device-width, initial-scale=1">`);
  writeFileSync(idx,html);
  console.log(`OK ${s.dir}: providers+shell synced, viewport ensured`);
}
if (check){ if (drift){ console.error(`${drift} drift(s). Run sync.`); process.exit(1); } console.log('SYNC CHECK OK'); }
else console.log('Done. Verify: grep -n "providers/index.mjs\\|shell/index.mjs" sites/*/index.html');
