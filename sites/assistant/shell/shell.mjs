// App shell v3: sticky navbar, theme stylesheet, landing hero OR compact workspace head.
// v3: Assistant is a real page (/assistant/), active-link state, theme.css injected.
// Additive only: never moves runtime DOM; dialog closed by default; no autofocus on load.
// Account module is optional prototyping only and disabled on public surfaces.
import { createAuth } from './auth.mjs';
const norm=p=>{ const s=String(p||'').split('#')[0].split('?')[0]; return s.length>1 ? s.replace(/\/+$/,'') : '/'; };
export function navModel(authed, { assistantHref='/assistant/', authOff=false, activePath='' } = {}){
  const base=[
    { label:'Home', href:'/' },
    ...(assistantHref ? [{ label:'Assistant', href:assistantHref }] : []),
    { label:'Brand desk', href:'/brand/' },
    { label:'Dev console', href:'/dev/' },
  ];
  const links=base.map(l=>({ ...l, current: !!activePath && norm(l.href)===norm(activePath) }));
  const actions = authOff ? [] : authed ? [{ label:'Sign out', action:'logout' }]
                                       : [{ label:'Login', action:'login' }, { label:'Register', action:'register' }];
  return { links, actions };
}
const CSS = `
.vv-nav{position:sticky;top:0;z-index:40;display:flex;align-items:center;gap:.5rem;
  padding:.5rem 1rem;background:rgba(15,23,42,.94);backdrop-filter:blur(6px);color:#e2e8f0;
  border-bottom:1px solid rgba(148,163,184,.25);font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
.vv-brand{font-weight:700;color:#fff;text-decoration:none;margin-right:.5rem;min-height:44px;display:inline-flex;align-items:center}
.vv-links{display:flex;gap:.25rem;flex:1;flex-wrap:wrap}
.vv-links a,.vv-actions button,.vv-burger{min-height:44px;min-width:44px;display:inline-flex;align-items:center;
  padding:0 .75rem;border-radius:.5rem;color:#e2e8f0;text-decoration:none;background:transparent;border:0;cursor:pointer;font:inherit}
.vv-links a:hover,.vv-actions button:hover,.vv-burger:hover{background:rgba(148,163,184,.18)}
.vv-actions{display:flex;gap:.25rem;align-items:center}
.vv-actions .vv-primary{background:#4f46e5;color:#fff}
.vv-user{color:#a5b4fc;padding:0 .5rem}
.vv-burger{display:none}
.vv-hero{padding:3rem 1rem 2rem;text-align:center;background:linear-gradient(180deg,#0f172a,#1e293b);color:#e2e8f0}
.vv-hero h1{font-size:clamp(1.6rem,4vw,2.6rem);margin:.25rem 0;color:#fff}
.vv-hero p{max-width:46rem;margin:.5rem auto;color:#cbd5e1}
.vv-cta{display:inline-flex;gap:.5rem;flex-wrap:wrap;justify-content:center;margin-top:1rem}
.vv-cta a,.vv-cta button{min-height:48px;padding:0 1.25rem;border-radius:.6rem;border:0;cursor:pointer;font:inherit;
  display:inline-flex;align-items:center;text-decoration:none}
.vv-cta .vv-primary{background:#4f46e5;color:#fff}
.vv-cta .vv-ghost{background:transparent;color:#e2e8f0;border:1px solid rgba(148,163,184,.4)}
.vv-trust{margin-top:1rem;color:#94a3b8;font-size:.9rem}
.vv-dialog{border:1px solid rgba(148,163,184,.35);border-radius:.75rem;padding:1.25rem;max-width:24rem;width:calc(100% - 2rem);
  background:#0f172a;color:#e2e8f0}
.vv-dialog::backdrop{background:rgba(2,6,23,.6)}
.vv-dialog label{display:block;margin:.5rem 0 .25rem}
.vv-dialog input{width:100%;min-height:44px;padding:0 .5rem;border-radius:.5rem;border:1px solid rgba(148,163,184,.4);
  background:#1e293b;color:#e2e8f0;box-sizing:border-box}
.vv-dialog .vv-row{display:flex;gap:.5rem;margin-top:1rem}
.vv-dialog button{min-height:44px;padding:0 1rem;border-radius:.5rem;border:0;cursor:pointer;font:inherit}
.vv-dialog .vv-primary{background:#4f46e5;color:#fff}
.vv-banner{font-size:.85rem;color:#fbbf24;border:1px solid rgba(251,191,36,.4);border-radius:.5rem;padding:.5rem;margin-bottom:.75rem}
.vv-status{min-height:1.25rem;color:#a5b4fc;margin-top:.5rem}
@media (max-width:720px){
  .vv-burger{display:inline-flex}
  .vv-links{display:none;flex-direction:column;width:100%}
  .vv-nav.vv-open .vv-links{display:flex}
  .vv-nav{flex-wrap:wrap}
  .vv-cta a,.vv-cta button{width:100%;justify-content:center}
}
`;
function el(doc, tag, attrs={}, ...kids){
  const n=doc.createElement(tag);
  for (const [k,v] of Object.entries(attrs)){
    if (k==='text') n.textContent=v;
    else if (k.startsWith('on') && typeof v==='function') n.addEventListener(k.slice(2), v);
    else if (v===true) n.setAttribute(k,'');
    else if (v!==false && v!=null) n.setAttribute(k,String(v));
  }
  for (const kid of kids) if (kid!=null) n.append(kid);
  return n;
}
export function mountShell(root, { doc=globalThis.document, win=globalThis.window } = {}){
  if (!root || !doc || root.dataset.vvShellMounted) return null;
  root.dataset.vvShellMounted='1';
  if (!doc.getElementById('vv-shell-style')){
    const st=doc.createElement('style'); st.id='vv-shell-style'; st.textContent=CSS; doc.head.append(st);
  }
  if (!doc.getElementById('vv-theme')){
    try{
      const link=doc.createElement('link');
      link.id='vv-theme'; link.rel='stylesheet';
      link.href=new URL('theme.css', import.meta.url).href;
      doc.head.append(link);
    }catch{}
  }
  const authOff   = root.dataset.shellAuth==='off';
  const workspace = root.dataset.shellWorkspace==='on';
  const heroOn    = root.dataset.shellHero!=='off' && !workspace;
  const assistantHref = root.dataset.assistantHref || '/assistant/';
  const activePath = win?.location?.pathname || '';
  const auth = createAuth({ store: win?.localStorage, sessionStore: win?.sessionStorage });
  const nav = el(doc,'header',{ class:'vv-nav', role:'banner' });
  const links = el(doc,'nav',{ class:'vv-links', 'aria-label':'Primary' });
  const actions = el(doc,'div',{ class:'vv-actions' });
  const burger = el(doc,'button',{ class:'vv-burger', 'aria-expanded':'false', 'aria-controls':'vv-nav-links', text:'☰',
    onclick:()=>{ const open=nav.classList.toggle('vv-open'); burger.setAttribute('aria-expanded',String(open)); } });
  links.id='vv-nav-links';
  nav.append(el(doc,'a',{ class:'vv-brand', href:'/', text:'VoxVow' }), burger, links, actions);
  function render(){
    const user = authOff ? null : auth.currentUser();
    const model = navModel(!!user, { assistantHref, authOff, activePath });
    links.textContent='';
    for (const l of model.links){
      const a=el(doc,'a',{ href:l.href, text:l.label,
        onclick:()=>{ nav.classList.remove('vv-open'); burger.setAttribute('aria-expanded','false'); } });
      if (l.current) a.setAttribute('aria-current','page');
      links.append(a);
    }
    actions.textContent='';
    if (user) actions.append(el(doc,'span',{ class:'vv-user', text:user }));
    for (const a of model.actions){
      const b=el(doc,'button',{ type:'button', class:a.action==='register'||a.action==='logout'?'vv-primary':'', text:a.label,
        onclick:()=>{ if (a.action==='logout'){ auth.logout(); render(); } else openDialog(a.action); } });
      actions.append(b);
    }
    doc.body.dataset.vvAuth = user ? 'in' : 'out';
  }
  let dialog=null, status=null, mode='login';
  function showDialog(){ if (typeof dialog.showModal==='function') dialog.showModal(); else dialog.setAttribute('open',''); }
  function closeDialog(){ if (typeof dialog.close==='function') dialog.close(); else dialog.removeAttribute('open'); }
  function openDialog(m){
    mode=m;
    if (!dialog){
      status=el(doc,'p',{ class:'vv-status', role:'status', 'aria-live':'polite' });
      const userI=el(doc,'input',{ name:'username', autocomplete:'username', required:true, 'aria-label':'Username' });
      const passI=el(doc,'input',{ name:'password', type:'password', autocomplete:'current-password', required:true, 'aria-label':'Password' });
      const form=el(doc,'form',{},
        el(doc,'label',{ text:'Username' }, userI),
        el(doc,'label',{ text:'Password' }, passI),
        el(doc,'div',{ class:'vv-row' },
          el(doc,'button',{ type:'submit', class:'vv-primary', text:'Continue' }),
          el(doc,'button',{ type:'button', text:'Cancel', onclick:()=>closeDialog() })));
      form.addEventListener('submit', async (e)=>{
        e.preventDefault();
        const u=userI.value.trim(), p=passI.value;
        try {
          if (mode==='register') await auth.register(u,p);
          await auth.login(u,p);
          status.textContent='Signed in.';
          closeDialog(); render();
        } catch (err){
          const map={ 'invalid-username':'Username: 3–32 chars, a–z 0–9 _ . -',
            'invalid-password':'Password: ≥10 chars with a letter and a digit.',
            'exists':'Username already taken on this browser.',
            'bad-credentials':'Wrong username or password.' };
          status.textContent=map[err.code]||'Sign-in failed.';
        }
      });
      dialog=el(doc,'dialog',{ class:'vv-dialog' },
        el(doc,'p',{ class:'vv-banner', text:'Local prototyping sign-in — not real security. Disabled on public sites.' }),
        el(doc,'h2',{ text:'Sign in' }), form, status);
      doc.body.append(dialog);
    }
    dialog.querySelector('h2').textContent = mode==='register' ? 'Create account' : 'Sign in';
    status.textContent='';
    showDialog();
  }
  root.append(nav);
  if (workspace){
    root.append(el(doc,'section',{ class:'vv-workspace-head', id:'top' },
      el(doc,'h1',{ text:'VoxVow Assistant' }),
      el(doc,'p',{ text:'Speak or type in English or Hindi. Agents discover, negotiate and book — on your own key, only with your consent. Interrupt anytime; bookings always need your Confirm.' })));
  } else if (heroOn){
    root.append(el(doc,'section',{ class:'vv-hero', id:'top' },
      el(doc,'p',{ text:'Open agentic web · MVP Profile 0.3' }),
      el(doc,'h1',{ text:'Speak. Agents book it for you.' }),
      el(doc,'p',{ text:'Voice-first, multilingual agents that discover, negotiate and book across websites — in your browser, on your own key, only with your consent.' }),
      el(doc,'div',{ class:'vv-cta' },
        el(doc,'a',{ class:'vv-primary', href:assistantHref, text:'Open the Assistant' }),
        el(doc,'a',{ class:'vv-ghost', href:'/brand/', text:'See the brand desk' }),
        authOff ? null : el(doc,'button',{ class:'vv-ghost', type:'button', text:'Create account', onclick:()=>openDialog('register') })),
      el(doc,'p',{ class:'vv-trust', text:'BYOK · consent cards · irreversible actions need your confirmation' })));
  }
  win?.addEventListener?.('keydown',(e)=>{ if (e.key==='Escape' && nav.classList.contains('vv-open')){ nav.classList.remove('vv-open'); burger.setAttribute('aria-expanded','false'); } });
  render();
  return { nav, auth };
}
