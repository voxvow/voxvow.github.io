export * from './auth.mjs';
export { mountShell, navModel } from './shell.mjs';
import { mountShell } from './shell.mjs';
function autoMount(){
  if (typeof document==='undefined') return;
  for (const root of document.querySelectorAll('[data-voxvow-shell]')){
    if (!root.dataset.vvShellMounted){ try{ mountShell(root); }catch{} }
  }
}
if (typeof document!=='undefined'){
  if (document.readyState==='loading') document.addEventListener('DOMContentLoaded', autoMount);
  else autoMount();
}
