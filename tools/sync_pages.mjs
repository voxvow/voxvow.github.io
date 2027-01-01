// Generates the Services and Account pages. They reuse root assets (/styles.css, /shell/*,
// /js/*) so there is no duplicated runtime to drift.
// Usage: node tools/sync_pages.mjs [--check]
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
    <div id="bookings"></div>
    <p id="storage-note" style="color:#475569;font-size:.9rem;margin-top:.75rem"></p>
    <p style="margin-top:1rem">
      <button id="forget" type="button" class="btn btn-secondary">Delete all booking data</button>
    </p>
  </section>
  <p style="margin-top:2rem"><a class="btn btn-primary" href="/assistant/">Book a session</a></p>
</main>
<style>
.booking-history{list-style:none;padding:0;margin:0}
.booking-history li{border:1px solid rgba(148,163,184,.3);border-radius:12px;padding:.75rem .9rem;margin-bottom:.6rem;line-height:1.6}
.booking-history .status-confirmed{color:#15803d;font-weight:600}
.booking-history .status-cancelled{color:#b91c1c;font-weight:600}
.booking-history button{margin-top:.5rem;min-height:44px}
</style>
<script type="module">
import authConfig from '/shell/auth-config.mjs';
import { createOidc } from '/shell/oidc.mjs';
import { App } from '/js/app.js';
const who=document.getElementById('who');
const list=document.getElementById('bookings');
const note=document.getElementById('storage-note');
const oidc=createOidc({ config: authConfig });
try{ await oidc.complete(); }catch(e){ who.textContent=e.message; }
if (!oidc.enabled){
  who.textContent='Accounts are not enabled on this deployment yet. You can still book by voice — no account is required.';
} else {
  const u=oidc.currentUser();
  who.textContent = u ? ('Signed in as '+u.name+(u.email?(' ('+u.email+')'):'')) : 'You are not signed in. Use Register or Sign in at the top right.';
}
function fmtDate(d){
  const t=new Date(d+'T00:00:00');
  return t.toLocaleDateString(undefined,{ weekday:'short', month:'short', day:'numeric' });
}
function render(){
  App.page.refresh();
  const res=App.page.listBookings();
  list.textContent='';
  if (!res.bookings.length){
    const p=document.createElement('p');
    p.style.color='#475569';
    p.textContent='No bookings yet. Book a session and it will appear here — even after you refresh.';
    list.append(p);
  } else {
    const ul=document.createElement('ul'); ul.className='booking-history';
    for (const b of res.bookings.slice().reverse()){
      const li=document.createElement('li');
      const head=document.createElement('strong'); head.textContent=b.code+' · '+b.serviceName;
      const when=document.createElement('span'); when.textContent=' — '+fmtDate(b.date)+', '+b.startTime+'–'+b.endTime;
      const st=document.createElement('span'); st.className='status-'+b.status; st.textContent=' · '+b.status;
      li.append(head,when,st);
      if (b.status==='confirmed'){
        const btn=document.createElement('button');
        btn.type='button'; btn.className='btn btn-secondary'; btn.textContent='Cancel booking';
        btn.addEventListener('click',()=>{
          const fee=App.page.getCancellationFee({ code:b.code, email:b.email });
          const msg=(fee.ok && fee.fee>0)
            ? ('Cancel '+b.code+'? A fee of '+fee.feeDisplay+' applies ('+fee.policy+').')
            : ('Cancel '+b.code+'?');
          if (!confirm(msg)) return;
          const out=App.page.cancelBooking({ code:b.code, email:b.email, expectedVersion:App.page.readState().version });
          if (!out.ok){ alert(out.reason); return; }
          render();
        });
        li.append(document.createElement('br'),btn);
      }
      ul.append(li);
    }
    list.append(ul);
  }
  const info=App.page.storageInfo();
  note.textContent = (info.mode==='browser' && info.persisted)
    ? 'Stored in this browser only. No server database yet — clearing site data removes these records.'
    : 'This browser is not allowing local storage, so bookings will not survive a refresh. Nothing was sent to a server.';
}
render();
window.addEventListener('focus',render);
window.addEventListener('storage',render);
document.getElementById('forget').addEventListener('click',()=>{
  if (!confirm('Delete every booking record stored in this browser? This cannot be undone.')) return;
  App.page.clearLocalData();
  render();
});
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
