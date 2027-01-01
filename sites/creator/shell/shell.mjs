// App shell v5: sticky navbar, theme, landing hero or workspace header, real OIDC auth.
// v5: data-shell-auth="off" disables ONLY the local demo module; real sign-in is gated by
// auth-config (authEnabled). Explicit hiding uses data-shell-hide-auth="on".
// The fake demo dialog is removed entirely. Additive: never moves runtime DOM.
import { createOidc } from './oidc.mjs';
import authConfig from './auth-config.mjs';
const norm=p=>{ const s=String(p||'').split('#')[0].split('?')[0]; return s.length>1 ? s.replace(/\/+$/,'') : '/'; };
export function navModel(authed, { assistantHref='/assistant/', authOff=false, activePath='', authEnabled=true } = {}){
  const base=[
    { label:'Home', href:'/' },
    ...(assistantHref ? [{ label:'Assistant', href:assistantHref }] : []),
    { label:'Services', href:'/services/' },
    { label:'Brand desk', href:'/brand/' },
    { label:'Dev console', href:'/dev/' },
  ];
  const links=base.map(l=>({ ...l, current: !!activePath && norm(l.href)===norm(activePath) }));
  const actions = (authOff || !authEnabled) ? []
    : authed ? [{ label:'Account', href:'/account/' }, { label:'Sign out', action:'logout' }]
             : [{ label:'Sign in', action:'signin' }, { label:'Register', action:'signup', primary:true }];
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
.vv-actions{display:flex;gap:.25rem;align-items:center;margin-left:auto}
.vv-actions .vv-primary{background:#4f46e5;color:#fff}
.vv-user{color:#a5b4fc;padding:0 .5rem;max-width:14rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.vv-account-link{min-height:44px;display:inline-flex;align-items:center;padding:0 .75rem;border-radius:.5rem;color:#e2e8f0;text-decoration:none}
.vv-account-link:hover{background:rgba(148,163,184,.18)}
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
  // "off" disables the local prototyping accounts only; real auth is governed by auth-config.
  const hideAuth  = root.dataset.shellHideAuth==='on';
  const workspace = root.dataset.shellWorkspace==='on';
  const heroOn    = root.dataset.shellHero!=='off' && !workspace;
  const assistantHref = root.dataset.assistantHref || '/assistant/';
  const activePath = win?.location?.pathname || '';
  const oidc = createOidc({ config: authConfig, win });
  const authEnabled = oidc.enabled;
  const nav = el(doc,'header',{ class:'vv-nav', role:'banner' });
  const links = el(doc,'nav',{ class:'vv-links', 'aria-label':'Primary' });
  const actions = el(doc,'div',{ class:'vv-actions' });
  const burger = el(doc,'button',{ class:'vv-burger', 'aria-expanded':'false', 'aria-controls':'vv-nav-links', text:'☰',
    onclick:()=>{ const open=nav.classList.toggle('vv-open'); burger.setAttribute('aria-expanded',String(open)); } });
  links.id='vv-nav-links';
  nav.append(el(doc,'a',{ class:'vv-brand', href:'/', text:'VoxVow' }), burger, links, actions);
  function render(){
    const user = authEnabled ? oidc.currentUser() : null;
    const model = navModel(!!user, { assistantHref, authOff:hideAuth, activePath, authEnabled });
    links.textContent='';
    for (const l of model.links){
      const a=el(doc,'a',{ href:l.href, text:l.label,
        onclick:()=>{ nav.classList.remove('vv-open'); burger.setAttribute('aria-expanded','false'); } });
      if (l.current) a.setAttribute('aria-current','page');
      links.append(a);
    }
    actions.textContent='';
    if (user) actions.append(el(doc,'span',{ class:'vv-user', text:user.name||String(user) }));
    for (const a of model.actions){
      if (a.href){ actions.append(el(doc,'a',{ class:'vv-account-link', href:a.href, text:a.label })); continue; }
      const b=el(doc,'button',{ type:'button', class:a.primary?'vv-primary':'', text:a.label,
        onclick:async ()=>{
          if (a.action==='logout'){ oidc.signOut(); return; }
          try{ await oidc.begin(a.action==='signup'?'signup':'signin'); }
          catch{ actions.append(el(doc,'span',{ class:'vv-user', text:'Sign-in unavailable.' })); }
        } });
      actions.append(b);
    }
    doc.body.dataset.vvAuth = user ? 'in' : 'out';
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
        el(doc,'a',{ class:'vv-ghost', href:'/services/', text:'See services' })),
      el(doc,'p',{ class:'vv-trust', text:'BYOK · consent cards · irreversible actions need your confirmation' })));
  }
  win?.addEventListener?.('keydown',(e)=>{ if (e.key==='Escape' && nav.classList.contains('vv-open')){ nav.classList.remove('vv-open'); burger.setAttribute('aria-expanded','false'); } });
  render();
  return { nav, oidc };
}
