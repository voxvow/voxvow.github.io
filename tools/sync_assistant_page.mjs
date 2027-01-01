// Mirrors the working creator site into sites/assistant (a real /assistant/ page).
// Byte-identical assets so every relative path keeps working; only the shell attrs and
// title change (workspace mode, no marketing hero). Root / keeps its embedded assistant
// so the official conformance check still passes.
// Usage: node tools/sync_assistant_page.mjs [--check]
import { readFileSync, writeFileSync, existsSync, cpSync, rmSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
const SRC='sites/creator', DEST='sites/assistant';
const SHELL_TAG='<div data-voxvow-shell data-shell-hero="off" data-shell-workspace="on" data-shell-auth="off"></div>';
const TITLE='<title>VoxVow Assistant</title>';
const skip=p=>{
  const parts=p.split(/[\\/]/);
  return parts.includes('tests') || p.endsWith('.bak') || p.endsWith('.hocon');
};
function transform(html){
  let out=html.replace(/<title>[\s\S]*?<\/title>/i, TITLE);
  if (!/<title>/i.test(out)) out=out.replace(/<head[^>]*>/i, m=>`${m}\n${TITLE}`);
  out=out.replace(/<div data-voxvow-shell[^>]*><\/div>/g, SHELL_TAG);
  return out;
}
function walk(dir, base=dir, out=[]){
  for (const name of readdirSync(dir)){
    const full=join(dir,name), rel=relative(base,full);
    if (skip(rel)) continue;
    if (statSync(full).isDirectory()) walk(full, base, out); else out.push(rel);
  }
  return out;
}
const check=process.argv.includes('--check');
if (!existsSync(`${SRC}/index.html`)){ console.error(`MISSING ${SRC}/index.html`); process.exit(1); }
if (check){
  let drift=0;
  if (!existsSync(`${DEST}/index.html`)){ console.error('DRIFT assistant page missing'); process.exit(1); }
  for (const rel of walk(SRC)){
    const a=join(SRC,rel), b=join(DEST,rel);
    if (!existsSync(b)){ console.error(`DRIFT missing ${b}`); drift++; continue; }
    const want = rel==='index.html' ? transform(readFileSync(a,'utf8')) : readFileSync(a,'utf8');
    if (want!==readFileSync(b,'utf8')){ console.error(`DRIFT ${b}`); drift++; }
  }
  const html=readFileSync(`${DEST}/index.html`,'utf8');
  if (!html.includes(SHELL_TAG)){ console.error('DRIFT assistant shell attrs'); drift++; }
  if (drift){ console.error(`${drift} drift(s). Run sync.`); process.exit(1); }
  console.log('ASSISTANT SYNC CHECK OK');
} else {
  if (existsSync(DEST)) rmSync(DEST,{ recursive:true, force:true });
  cpSync(SRC, DEST, { recursive:true, filter:(s)=>!skip(relative(SRC,s)||'.') });
  const idx=`${DEST}/index.html`;
  writeFileSync(idx, transform(readFileSync(`${SRC}/index.html`,'utf8')));
  console.log('OK sites/assistant: mirrored from creator (workspace mode, no hero)');
}
