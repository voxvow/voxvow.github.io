// Idempotently mounts the providers panel into creator/dev/brand index.html.
// Additive only: inserts a mount point + module script before </body>. Backs up .bak.
// Never touches generated network files, vendor/, README, CLAUDE.md, docs/.
import { readFileSync, writeFileSync, existsSync, copyFileSync } from 'node:fs';
const targets = [
  { file:'sites/creator/index.html', src:'packages/voxvow-providers/index.mjs' },
  { file:'sites/dev/index.html',     src:'../packages/voxvow-providers/index.mjs' },
  { file:'sites/brand/index.html',   src:'../packages/voxvow-providers/index.mjs' },
];
const MARKER = 'data-voxvow-providers';
for (const { file, src } of targets){
  if (!existsSync(file)){ console.log(`WARN missing ${file} — skipped (report, continue).`); continue; }
  const html = readFileSync(file, 'utf8');
  if (html.includes(MARKER)){ console.log(`OK already patched: ${file}`); continue; }
  if (!/<\/body>/i.test(html)){ console.log(`WARN no </body> in ${file} — skipped, patch manually.`); continue; }
  copyFileSync(file, file + '.bak');
  const inject = `\n<div ${MARKER}></div>\n<script type="module" src="${src}"></script>\n`;
  writeFileSync(file, html.replace(/<\/body>/i, inject + '</body>'));
  console.log(`PATCHED ${file} (backup ${file}.bak). Verify script src matches the Pages deploy mapping (Step 0 grep of .github/workflows).`);
}
console.log('CSP: if a Content-Security-Policy meta exists, extend connect-src with: https://api.otari.ai https://openrouter.ai https://api.openai.com https://api.groq.com https://generativelanguage.googleapis.com https://api.anthropic.com https://integrate.api.nvidia.com plus your relay origin. This script does not modify CSP.');
