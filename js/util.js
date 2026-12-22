// 小工具
export const $=s=>document.querySelector(s);
export const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
export const svg=(d,s=20,w=2)=>{const h=el('span');h.innerHTML=`<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;return h.firstChild};
export const today=()=>Math.floor((Date.now()-new Date().getTimezoneOffset()*6e4)/864e5);
export const ymd=(d=new Date())=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
export const ls={get(k,d=null){try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true}catch{return false}}};
let tt;export function toast(x,ms=2600){const t=$('#toast');t.textContent=x;t.hidden=false;clearTimeout(tt);tt=setTimeout(()=>t.hidden=true,ms)}
export const I={
like:'<path d="M12 20.200C8.200 17.200 3.300 13.700 3.300 9.200A4.700 4.700 0 0 1 8 4.400c1.700 0 3.100.9 4 2.300.9-1.400 2.300-2.300 4-2.300a4.700 4.700 0 0 1 4.700 4.800c0 4.500-4.900 8-8.700 11z"/>',
re:'<path d="M20 11.800a8 8 0 0 1-11.700 7.100L4.200 20l1.200-3.900A8 8 0 1 1 20 11.800z"/>',
rep:'<path d="M4 12.500V10a3 3 0 0 1 3-3h11M15 4l3 3-3 3M20 11.500V14a3 3 0 0 1-3 3H6M9 20l-3-3 3-3"/>',
send:'<path d="M20.500 4 3.800 9.700l6.700 3.400zM20.500 4l-5.300 16.500-4.700-7.400z"/>',
dots:'<path d="M5.500 12h.01M12 12h.01M18.500 12h.01" stroke-width="2.600"/>',back:'<path d="m14.500 5-7 7 7 7"/>',up:'<path d="M12 19V5.500M6 11l6-6 6 6"/>',down:'<path d="m6 9.500 6 6 6-6"/>',right:'<path d="m9.500 6 6 6-6 6"/>',plus:'<path d="M12 6v12M6 12h12"/>',check:'<path d="m5.500 12.500 4.300 4.300L18.500 8"/>',me:'<circle cx="12" cy="8.500" r="4"/><path d="M4.500 20c.8-4 3.800-6 7.500-6s6.700 2 7.500 6"/>'};
