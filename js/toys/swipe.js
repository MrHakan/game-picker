// Swipe: right to keep, left to pass, up to play it right now. The keepers meet at the end.
import * as core from '../core.js';
import {$,$$,esc,plural,cover,art,stampOf,icon,calm,wait} from '../ui.js';
import {swish,pop} from '../sfx.js';
export default {id:'swipe',name:'Keep or pass',line:'Right to keep, left to pass, up to play it now.',need:3,mount(el,ctx){
  const cards=core.draw(ctx.games,12),kept=[];let i=0,dead=false,busy=false;
  const face=g=>`<article class="sw-card" data-id="${g.appid}">${cover(g,'sw-art',true)}<div class="sw-shot"></div><div class="sw-text">${stampOf(g)}<h3>${esc(g.name)}</h3><p class="sw-about">${esc((g.tags||[]).join(', '))}</p><small>${g.hours?core.hoursText(g.hours)+' played':'Never launched'}${g.rating==null?'':`, players ${g.rating.toFixed(0)}%`}</small></div><b class="sw-yes">Keep</b><b class="sw-no">Pass</b><b class="sw-now">Tonight!</b></article>`;
  function show(){
    if(dead)return;if(i>=cards.length||kept.length>=6)return finish();
    el.innerHTML=`<div class="swipe">${cards.slice(i,i+3).reverse().map(face).join('')}</div><div class="sw-buttons"><button class="btn round" type="button" data-go="-1" aria-label="Pass">${icon('close')}</button><button class="btn" type="button" data-go="0">Play it tonight</button><button class="btn round yes" type="button" data-go="1" aria-label="Keep">${icon('heart')}</button></div><p class="toy-note">${plural(cards.length-i,'card')} left, ${kept.length} kept</p>`;
    const card=$$('.sw-card',el).at(-1),g=cards[i];busy=false;fill(card,g);if(cards[i+1])fill($$('.sw-card',el).at(-2),cards[i+1]);
    let d=null;const move=(x,y)=>{card.style.transform=`translate(${x}px,${y}px) rotate(${x/18}deg)`;card.style.setProperty('--yes',Math.max(0,x/110));card.style.setProperty('--no',Math.max(0,-x/110));card.style.setProperty('--now',Math.max(0,(-y-Math.abs(x))/110))};
    card.onpointerdown=e=>{d={x:e.clientX,y:e.clientY,t:e.timeStamp};card.setPointerCapture(e.pointerId);card.style.transition='none'};
    card.onpointermove=e=>{if(d)move(e.clientX-d.x,e.clientY-d.y)};
    card.onpointerup=card.onpointercancel=e=>{if(!d)return;const x=e.clientX-d.x,y=e.clientY-d.y,v=x/Math.max(1,e.timeStamp-d.t);d=null;card.style.transition='';if(e.type==='pointerup'&&-y>120&&-y>Math.abs(x))go(0);else if(e.type==='pointerup'&&(Math.abs(x)>100||Math.abs(v)>.7&&Math.abs(x)>30))go(Math.sign(x));else{move(0,0);if(Math.hypot(x,y)<6&&e.type==='pointerup')ctx.open(g)}};
    for(const b of $$('[data-go]',el))b.onclick=()=>go(+b.dataset.go);
  }
  async function fill(card,g){const a=await core.aboutGame(g);if(dead||!card.isConnected)return;if(a.shots[0])$('.sw-shot',card).innerHTML=art(a.shots[0],'','',true);if(a.text)$('.sw-about',card).textContent=a.text}
  async function go(dir){
    if(busy||dead)return;busy=true;const card=$$('.sw-card',el).at(-1),g=cards[i];if(!card)return;
    if(dir===0){pop(1.4);ctx.win(g);busy=false;return}
    dir>0?pop():swish();if(dir>0)kept.push(g);card.style.setProperty(dir>0?'--yes':'--no',1);card.style.transform=`translate(${dir*130}%,-6%) rotate(${dir*24}deg)`;card.style.opacity=0;i++;await wait(calm()?0:230);show();
  }
  function finish(){
    if(kept.length===1)return ctx.win(kept[0]);
    if(!kept.length){el.innerHTML='<div class="toy-end"><h3>You passed on all of them.</h3><p>Fair enough. Shuffle and go again?</p><button class="sail small" type="button">Deal again</button></div>';$('button',el).onclick=ctx.again;return}
    el.innerHTML=`<div class="toy-end"><h3>You kept ${kept.length}.</h3><p>Tap the one you want most, or let luck settle it.</p><div class="hand">${kept.map(g=>`<button type="button" class="pick-card" data-id="${g.appid}">${cover(g)}${stampOf(g)}<b>${esc(g.name)}</b></button>`).join('')}</div><button class="sail small" type="button" id="luck">Let luck decide</button></div>`;
    for(const b of $$('[data-id]',el))b.onclick=()=>ctx.win(core.gameById(b.dataset.id));$('#luck',el).onclick=()=>{const c=core.choose(kept);ctx.win(c.game,{chance:c.chance,from:kept.length})};
  }
  show();ctx.key=k=>{const d={ArrowRight:1,ArrowLeft:-1,ArrowUp:0}[k];if(d!==undefined&&$('.sw-card',el)){go(d);return true}};
  return()=>{dead=true};
}};
