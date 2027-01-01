export * from './providers.mjs';
export * from './vault.mjs';
export * from './engine.mjs';
export { mount, filterPanelInputs } from './ui.mjs';
import { mount } from './ui.mjs';
function pickHost(){
  if (typeof document==='undefined') return null;
  return document.querySelector('#assistant,[data-assistant]')
      || document.querySelector('#settings,[data-tab="settings"],#tab-settings')
      || document.querySelector('[data-voxvow-providers]');
}
function autoMount(){
  const host=pickHost();
  if (host && !host.dataset.vvMounted){ try{ mount(host); }catch{} }
}
if (typeof document!=='undefined'){
  if (document.readyState==='loading') document.addEventListener('DOMContentLoaded', autoMount);
  else autoMount();
}
