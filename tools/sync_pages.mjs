// Generates the Services and Account pages. They reuse root assets (/styles.css, /shell/*)
// so there is no duplicated runtime to drift. Usage: node tools/sync_pages.mjs [--check]
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
const head=(title,desc)=>`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${title}</title>
<meta name="description" content="${desc}">
<link rel="stylesheet" href="/styles.css">
</head>
<body>
<script type="module" src="/shell/index.mjs"></script>
<div data-voxvow-shell data-shell-hero="off" data-shell-auth="off"></div>
`;
const foot=`</body>
</html>
`;
const services=head('VoxVow — Services','Concrete, deliverable services you can book by voice or text.')+`
<main class="container" style="max-width:1100px;margin:0 auto;padding:1.5rem 1rem">
  <h1 class="section-title">Services</h1>
  <p style="max-width:65ch;color:#475569">Every session is one-to-one, booked by voice or text, and confirmed by you before anything is committed. Payment is collected at the session — no online payment is taken on this site.</p>
  <div id="svc-list" class="services-grid" style="margin-top:1.5rem"></div>
  <section style="margin-top:2rem">
    <h2 class="section-title">How booking works</h2>
    <ol style="max-width:65ch;line-height:1.7;color:#475569">
      <li>Ask the assistant for a service and a date, by voice or by typing.</li>
      <li>It checks real availability and holds a slot for 10 minutes.</li>
      <li>You review the details on a confirmation card and press Confirm yourself.</li>
      <li>You receive a booking code. Free cancellation up to 2 hours before.</li>
    </ol>
    <p style="margin-top:1rem"><a class="btn btn-primary" href="/assistant/">Book by voice</a></p>
  </section>
</main>
<script type="module">
import { CreatorData } from '/js/creator-data.js';
const wrap=document.getElementById('svc-list');
for (const s of CreatorData.SERVICES){
  const card=document.createElement('article');
  card.className='service-card';
  const h=document.createElement('h3'); h.textContent=s.name;
  const p=document.createElement('p'); p.textContent=s.description;
  const meta=document.createElement('p'); meta.className='service-meta';
  meta.textContent=s.durationMin+' minutes · ₹'+s.rate.toLocaleString('en-IN');
  const a=document.createElement('a'); a.className='btn btn-secondary'; a.href='/assistant/'; a.textContent='Book '+s.name;
  card.append(h,p,meta,a); wrap.append(card);
}
</script>
`+foot;
const account=head('VoxVow — Account','Your VoxVow account and bookings.')+`
<main class="container" style="max-width:900px;margin:0 auto;padding:1.5rem 1rem">
  <h1 class="section-title">Your account</h1>
  <p id="who" style="color:#475569">Checking sign-in…</p>
  <section style="margin-top:1.5rem">
    <h2 class="section-title">Your bookings</h2>
    <p id="bookings" style="color:#475569">Bookings made in this browser will appear here.</p>
  </section>
  <p style="margin-top:2rem"><a class="btn btn-primary" href="/assistant/">Book a session</a></p>
</main>
<script type="module">
import authConfig from '/shell/auth-config.mjs';
import { createOidc } from '/shell/oidc.mjs';
const who=document.getElementById('who');
const oidc=createOidc({ config: authConfig });
try{ await oidc.complete(); }catch(e){ who.textContent=e.message; }
if (!oidc.enabled){
  who.textContent='Accounts are not enabled on this deployment yet. You can still book by voice — no account is required.';
} else {
  const u=oidc.currentUser();
  who.textContent = u ? ('Signed in as '+u.name+(u.email?(' ('+u.email+')'):'')) : 'You are not signed in. Use Register or Sign in at the top right.';
}
</script>
`+foot;
const pages=[['sites/services/index.html',services],['sites/account/index.html',account]];
const check=process.argv.includes('--check');
let drift=0;
for (const [file,content] of pages){
  if (check){
    if (!existsSync(file)||readFileSync(file,'utf8')!==content){ console.error('DRIFT '+file); drift++; }
    continue;
  }
  mkdirSync(file.split('/').slice(0,-1).join('/'),{ recursive:true });
  writeFileSync(file,content);
  console.log('OK '+file);
}
if (check){ if(drift){ console.error(drift+' drift(s).'); process.exit(1);} console.log('PAGES SYNC CHECK OK'); }
