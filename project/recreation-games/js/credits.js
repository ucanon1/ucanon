import{photoItems}from'./photo-catalog.js';
import{illustrationItems}from'./illustrations.js';
const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function render(id,items){document.getElementById(id).innerHTML=items.map(item=>`<article class="credit-card"><img loading="lazy" src="${escape(item.src)}" alt="${escape(item.answer)}"><h3>${escape(item.answer)}</h3><p>${escape(item.author)}</p><a href="${escape(item.source)}" target="_blank" rel="noopener">원본 · ${escape(item.title||item.answer)}</a><p><a href="${escape(item.licenseUrl)}" target="_blank" rel="noopener">${escape(item.license)}</a></p></article>`).join('');}
render('photoCredits',photoItems);
document.getElementById('iconCredits').innerHTML=illustrationItems.map(item=>`<article class="credit-card"><img loading="lazy" src="${escape(item.src)}" alt="${escape(item.answer)}"><h3>${escape(item.answer)}</h3><p>imagegen으로 제작한 입체 일러스트</p></article>`).join('');
