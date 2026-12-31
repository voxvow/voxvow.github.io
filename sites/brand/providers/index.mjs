export * from './providers.mjs';
export * from './vault.mjs';
export * from './engine.mjs';
export { mount } from './ui.mjs';
import { mount } from './ui.mjs';
function autoMount(){
  if (typeof document==='undefined') return;
  for (const root of document.querySelectorAll('[data-voxvow-providers]')){
    if (!root.dataset.vvMounted){ root.dataset.vvMounted='1'; try{ mount(root); }catch{} }
  }
}
if (typeof document!=='undefined'){
  if (document.readyState==='loading') document.addEventListener('DOMContentLoaded', autoMount);
  else autoMount();
}
