// Syncs providers + shell kits into each site so Pages deploy carries them.
// v3: canonical shell attrs — account UI disabled on ALL public surfaces (production stance:
// no fake auth; real accounts arrive with the cloud phase). Rewrites existing marker attrs.
// Usage: node tools/sync_providers_kit.mjs [--check]
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync } from 'node:fs';
const KITS = [
  { src:'packages/voxvow-providers', dest:'providers', files:['providers.mjs','vault.mjs','engine.mjs','ui.mjs','index.mjs'],
    script:'<script type="module" src="providers/index.mjs"></script>', marker:'data-voxvow-providers', where:'end' },
  { src:'packages/voxvow-shell', dest:'shell', files:['auth.mjs','shell.mjs','index.mjs'],
    script:'<script type="module" src="shell/index.mjs"></script>', marker:'data-voxvow-shell', where:'start' },
];
const SITES = [
  { dir:'sites/creator', shellAttrs:'data-shell-hero="on" data-shell-auth="off"' },
  { dir:'sites/brand',   shellAttrs:'data-shell-hero="off" data-shell-auth="off"' },
  { dir:'sites/dev',     shellAttrs:'data-shell-hero="off" data-shell-auth="off"' },
];
const shellTag = (s)=>`<div data-voxvow-shell ${s.shellAttrs}></div>`;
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
    if (!html.includes(shellTag(s))){ console.error(`DRIFT shell attrs in ${idx} (expected auth off)`); drift++; }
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
      html=html.replace(/<div data-voxvow-shell[^>]*><\/div>/g, shellTag(s));
      if (!html.includes(k.marker)) html=html.replace(/<body[^>]*>/i,m=>`${m}\n${shellTag(s)}\n${k.script}`);
      else if (!html.includes(k.script)) html=html.replace(/<body[^>]*>/i,m=>`${m}\n${k.script}`);
    }
  }
  if (!/name="viewport"/.test(html)) html=html.replace(/<head[^>]*>/i,m=>`${m}\n<meta name="viewport" content="width=device-width, initial-scale=1">`);
  writeFileSync(idx,html);
  console.log(`OK ${s.dir}: kits synced, shell auth OFF (production stance)`);
}
if (check){ if (drift){ console.error(`${drift} drift(s). Run sync.`); process.exit(1); } console.log('SYNC CHECK OK'); }
else console.log('Done. Verify: grep -n "data-voxvow-shell" sites/*/index.html');
