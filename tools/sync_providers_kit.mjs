// Syncs providers + shell kits into each site so Pages deploy carries them.
// v4: byte-idempotent. Canonical script tags are KEPT in place (no remove/re-add churn);
// only wrong-path legacy tags are stripped and duplicates collapsed. Shell attrs canonical:
// account UI disabled on ALL public surfaces (real accounts arrive with the cloud phase).
// Usage: node tools/sync_providers_kit.mjs [--check]
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync } from 'node:fs';
const KITS = [
  { src:'packages/voxvow-providers', dest:'providers', files:['providers.mjs','vault.mjs','engine.mjs','ui.mjs','index.mjs'], where:'end' },
  { src:'packages/voxvow-shell', dest:'shell', files:['auth.mjs','shell.mjs','index.mjs','oidc.mjs','auth-config.mjs','theme.css'], where:'start' },
];
const SITES = [
  { dir:'sites/creator', shellAttrs:'data-shell-hero="on" data-shell-auth="off"' },
  { dir:'sites/brand',   shellAttrs:'data-shell-hero="off" data-shell-auth="off"' },
  { dir:'sites/dev',     shellAttrs:'data-shell-hero="off" data-shell-auth="off"' },
];
const scriptFor = (k)=>`<script type="module" src="${k.dest}/index.mjs"></script>`;
const markerFor = (k,s)=> k.dest==='shell' ? `<div data-voxvow-shell ${s.shellAttrs}></div>` : `<div data-voxvow-${k.dest}></div>`;
const markerAttr = (k)=> k.dest==='shell' ? 'data-voxvow-shell' : `data-voxvow-${k.dest}`;
const countOf = (hay,needle)=> hay.split(needle).length-1;
const check=process.argv.includes('--check');
let drift=0;
for (const s of SITES){
  const idx=`${s.dir}/index.html`;
  if (!existsSync(idx)){ console.error(`MISSING ${idx}`); drift++; continue; }
  if (check){
    for (const k of KITS){
      for (const f of k.files){
        const a=`${k.src}/${f}`, b=`${s.dir}/${k.dest}/${f}`;
        if (!existsSync(a)||!existsSync(b)||readFileSync(a,'utf8')!==readFileSync(b,'utf8')){ console.error(`DRIFT ${b}`); drift++; }
      }
    }
    const html=readFileSync(idx,'utf8');
    for (const k of KITS){
      const n=countOf(html, scriptFor(k));
      if (n!==1){ console.error(`DRIFT script count ${k.dest} in ${idx} = ${n} (expected 1)`); drift++; }
    }
    if (countOf(html, markerFor(KITS[1],s))!==1){ console.error(`DRIFT shell attrs in ${idx} (expected auth off)`); drift++; }
    if (/voxvow-providers\/index\.mjs/.test(html)){ console.error(`DRIFT old providers src in ${idx}`); drift++; }
    if (!/name="viewport"/.test(html)){ console.error(`DRIFT viewport meta in ${idx}`); drift++; }
    continue;
  }
  let html=readFileSync(idx,'utf8');
  if (!existsSync(idx+'.bak')) copyFileSync(idx,idx+'.bak');
  for (const k of KITS){
    mkdirSync(`${s.dir}/${k.dest}`,{ recursive:true });
    for (const f of k.files){
      if (!existsSync(`${k.src}/${f}`)){ console.error(`MISSING ${k.src}/${f}`); process.exit(1); }
      copyFileSync(`${k.src}/${f}`, `${s.dir}/${k.dest}/${f}`);
    }
    const tag=scriptFor(k), canonicalSrc=`${k.dest}/index.mjs`, attr=markerAttr(k), mTag=markerFor(k,s);
    // 1) strip ONLY non-canonical script tags for this kit (legacy paths); keep canonical untouched
    html=html.replace(/<script type="module" src="([^"]*)"><\/script>[ \t]*\n?/g,(m,src)=>{
      if (!src.endsWith(`${k.dest}/index.mjs`)) return m;
      return src===canonicalSrc ? m : '';
    });
    // 2) collapse duplicate canonical tags (keep the first)
    const first=html.indexOf(tag);
    if (first!==-1){
      const head=html.slice(0,first+tag.length);
      const tail=html.slice(first+tag.length).split(tag).join('');
      html=head+tail;
    }
    // 3) canonicalise shell attributes (no-op when already correct)
    if (k.dest==='shell') html=html.replace(/<div data-voxvow-shell[^>]*><\/div>/g, mTag);
    // 4) insert only what is genuinely missing
    const hasMarker=html.includes(attr), hasScript=html.includes(tag);
    if (k.where==='end'){
      if (!hasMarker && !hasScript) html=html.replace(/<\/body>/i,`\n${mTag}\n${tag}\n</body>`);
      else if (!hasMarker)          html=html.replace(/<\/body>/i,`\n${mTag}\n</body>`);
      else if (!hasScript)          html=html.replace(/<\/body>/i,`\n${tag}\n</body>`);
    } else {
      if (!hasMarker && !hasScript) html=html.replace(/<body[^>]*>/i,m=>`${m}\n${mTag}\n${tag}`);
      else if (!hasMarker)          html=html.replace(/<body[^>]*>/i,m=>`${m}\n${mTag}`);
      else if (!hasScript)          html=html.replace(/<body[^>]*>/i,m=>`${m}\n${tag}`);
    }
  }
  if (!/name="viewport"/.test(html)) html=html.replace(/<head[^>]*>/i,m=>`${m}\n<meta name="viewport" content="width=device-width, initial-scale=1">`);
  writeFileSync(idx,html);
  console.log(`OK ${s.dir}: kits synced (idempotent), shell auth OFF`);
}
if (check){ if (drift){ console.error(`${drift} drift(s). Run sync.`); process.exit(1); } console.log('SYNC CHECK OK'); }
else console.log('Done. Re-running must produce zero git diff.');
