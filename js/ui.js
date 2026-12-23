// Small helpers shared by every page and toy.
import {criticScore,capsule,header,poster} from './core.js';
export const $=(s,r=document)=>r.querySelector(s);
export const $$=(s,r=document)=>[...r.querySelectorAll(s)];
export const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const plural=(n,one,many=one+'s')=>`${n.toLocaleString('en')} ${n===1?one:many}`;
export const when=t=>new Date(t).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
export const clamp=(v,a,b)=>Math.min(b,Math.max(a,v)),lerp=(a,b,t)=>a+(b-a)*t;
export const wait=ms=>new Promise(r=>setTimeout(r,ms));
const still=matchMedia('(prefers-reduced-motion: reduce)');export const calm=()=>still.matches;
/* An open game page sits above everything else, so anything that must be seen over it has to be raised again. */
function raise(el){if(!el.showPopover)return;if(el.matches(':popover-open'))el.hidePopover();el.showPopover()}
let timer;
export function toast(text){const t=$('#toast');t.textContent=text;raise(t);if($('#game').open)$('#gameStatus').textContent=text;/* screen readers only hear what is inside an open dialog */t.classList.add('show');clearTimeout(timer);timer=setTimeout(()=>t.classList.remove('show'),3200)}

/* Redraw part of a page without throwing keyboard users back to its start: the control that had focus gets it again. */
export function keepFocus(root,redraw){
  const a=document.activeElement,data=a&&root.contains(a)&&a!==root?Object.entries(a.dataset).map(([k,v])=>`[data-${k.replace(/[A-Z]/g,c=>'-'+c.toLowerCase())}="${CSS.escape(v)}"]`).join(''):'',find=a?.id&&root.contains(a)?'#'+CSS.escape(a.id):data&&a.tagName.toLowerCase()+data;
  const nth=find?$$(find,root).indexOf(a):0;redraw();if(!find)return;const all=$$(find,root),again=all[nth]||all[0];if(again)again.focus({preventScroll:true});else if(root.tabIndex>=-1&&root.hasAttribute('tabindex'))root.focus({preventScroll:true});
}

/* ---------- Artwork: falls back to a smaller picture, then to the game's name on a plain cover ---------- */
export const art=(src,fallback,cls='',eager)=>`<img class="${cls}" src="${src}" data-fallback="${fallback}" alt="" ${eager?'':'loading="lazy"'} decoding="async">`;
export const cover=(g,cls='',eager)=>`<span class="cover ${cls}" data-name="${esc(g.name)}"><img src="${poster(g)||header(g)}" data-fallback="${header(g)}" data-last="${capsule(g)}" alt="" ${eager?'':'loading="lazy"'} decoding="async" draggable="false"></span>`;
document.addEventListener('error',e=>{
  const i=e.target;if(i.tagName!=='IMG')return;
  for(const k of ['fallback','last']){const f=i.dataset[k];if(f){delete i.dataset[k];if(i.src!==f){i.src=f;return}}}
  i.classList.add('missing');i.parentElement?.classList.contains('cover')&&i.parentElement.classList.add('bare');
},true);
const images=new Map();
/* For canvases: resolves to an image that may be drawn, or null. */
export function picture(...urls){
  const key=urls.filter(Boolean).join('|');if(images.has(key))return images.get(key);
  const p=(async()=>{for(const u of urls.filter(Boolean)){const im=await new Promise(r=>{const i=new Image();i.crossOrigin='anonymous';i.onload=()=>r(i);i.onerror=()=>r(null);i.src=u});if(im)return im}return null})();
  images.set(key,p);return p;
}
export const coverPicture=g=>picture(poster(g),header(g),capsule(g));
/* Fill a box with an image, cropped, the way object-fit: cover does. */
export function drawCover(ctx,im,x,y,w,h){const s=Math.max(w/im.width,h/im.height),sw=w/s,sh=h/s;ctx.drawImage(im,(im.width-sw)/2,(im.height-sh)/2,sw,sh,x,y,w,h)}
export function fitCanvas(c,w,h){const d=Math.min(devicePixelRatio||1,2);c.width=Math.round(w*d);c.height=Math.round(h*d);const x=c.getContext('2d');x.setTransform(d,0,0,d,0,0);return x}

/* ---------- The critics' stamp: a score with a ring that fills up to it ---------- */
export const stamp=(score,size='')=>score==null?'':`<span class="stamp ${size}" style="--p:${score}" title="Critics: ${score} out of 100"><b>${score}</b></span>`;
export const stampOf=(g,size)=>stamp(criticScore(g),size);

const ICONS={
  pin:'<path d="M8 3h8l-1 6 3 4H6l3-4zM12 13v8"/>',fav:'<path d="m12 3 2.7 5.8 6.3.8-4.6 4.3 1.2 6.2L12 17l-5.6 3.1 1.2-6.2L3 9.6l6.3-.8z"/>',
  store:'<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>',share:'<path d="M12 15V3M8 7l4-4 4 4M5 12v8h14v-8"/>',close:'<path d="M6 6l12 12M18 6 6 18"/>',
  back:'<path d="M15 5l-7 7 7 7"/>',next:'<path d="M9 5l7 7-7 7"/>',tune:'<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  heart:'<path d="M12 20S4 14.5 4 9a4 4 0 0 1 8-1.5A4 4 0 0 1 20 9c0 5.5-8 11-8 11z"/>',play:'<path d="M7 4l13 8-13 8z"/>',left:'<path d="M19 12H5M11 6l-6 6 6 6"/>',right:'<path d="M5 12h14M13 6l6 6-6 6"/>',down:'<path d="M12 5v14M6 13l6 6 6-6"/>'
};
export const icon=n=>`<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;

/* ---------- Paper confetti in the toy's own colours ---------- */
export function confetti(colors=['#b01f73','#f0b429','#2b59c3','#2f8f5b','#f4f8fa']){
  if(calm())return;const c=$('#confetti');raise(c);const x=fitCanvas(c,innerWidth,innerHeight);
  const bits=Array.from({length:130},(_,i)=>({x:innerWidth*(i%2?-.02:1.02),y:innerHeight*.72,vx:(i%2?1:-1)*(5+Math.random()*13),vy:-8-Math.random()*13,s:6+Math.random()*8,c:colors[i%colors.length],r:Math.random()*6,v:(Math.random()-.5)*.35})),t0=performance.now();
  (function f(now){x.clearRect(0,0,innerWidth,innerHeight);for(const p of bits){p.x+=p.vx;p.y+=p.vy;p.vy+=.34;p.vx*=.985;p.r+=p.v;x.save();x.translate(p.x,p.y);x.rotate(p.r);x.scale(1,Math.cos(p.r*2.3));x.fillStyle=p.c;x.fillRect(-p.s/2,-p.s/3,p.s,p.s*.66);x.restore()}if(now-t0<2600)requestAnimationFrame(f);else{x.clearRect(0,0,innerWidth,innerHeight);c.hidePopover?.()}})(t0);
}
