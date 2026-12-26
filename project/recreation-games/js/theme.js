import {normalizeTheme} from './core.js';

export function applyTheme(value){
  const theme=normalizeTheme(value);
  document.documentElement.dataset.theme=theme;
  const meta=document.querySelector('meta[name="theme-color"]');
  if(meta)meta.content=getComputedStyle(document.documentElement).getPropertyValue('--theme-page').trim()||'#f2fbff';
}
