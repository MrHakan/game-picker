// Booster pack: tear it open, turn five cards, keep one. Rarity is the critics' score.
import * as core from '../core.js';
import {$,$$,esc,cover,stampOf,calm,wait,clamp} from '../ui.js';
import {rip,pop,good} from '../sfx.js';
export const rarity=g=>{const c=core.criticScore(g)??(g.rating==null?0:g.rating-8);return c>=90?['legend','Legendary']:c>=82?['epic','Epic']:c>=74?['rare','Rare']:['common','Common']};
export default {id:'pack',name:'Booster pack',line:'Tear it open, turn five cards, keep one. Rarity comes from the critics.',need:5,mount(el,ctx){
  const good_=ctx.games.filter(g=>['legend','epic'].includes(rarity(g)[0])),star=good_.length?core.draw(good_,1):[],five=core.shuffled([...star,...core.draw(ctx.games.filter(g=>g!==star[0]),5-star.length)]);let dead=false,open=0,kept=false;
  el.innerHTML=`<div class="pack-stage"><button type="button" class="pack" aria-label="Tear the pack open"><span class="pack-top"></span><span class="pack-body"><b>Backlog</b><small>${star.length?'5 games, one of them good':'5 games'}</small></span></button></div><p class="toy-note">Tap the pack, or pull across the top.</p>`;
  const pack=$('.pack',el);let sx=null;pack.onpointerdown=e=>{sx=e.clientX;pack.setPointerCapture(e.pointerId)};pack.onpointermove=e=>{if(sx!=null)pack.style.setProperty('--tear',clamp(Math.abs(e.clientX-sx)/170,0,1))};pack.onpointerup=e=>{const far=sx!=null&&Math.abs(e.clientX-sx)/170>.6;sx=null;if(far)tear();else pack.style.setProperty('--tear',0)};pack.onpointercancel=()=>{sx=null;pack.style.setProperty('--tear',0)};
  const tear=pack.onclick=async()=>{if(pack.disabled)return;pack.disabled=true;rip();core.setFlag('gacha');pack.classList.add('torn');await wait(calm()?50:620);if(!dead)deal()};
  function deal(){
    el.innerHTML=`<div class="fan">${five.map((g,i)=>{const [k,n]=rarity(g);return `<button type="button" class="tc ${k}" style="--i:${i}" data-i="${i}" aria-label="Card ${i+1}, face down"><span class="tc-in"><span class="tc-back"></span><span class="tc-face">${cover(g,'',true)}${stampOf(g)}<span class="tc-name"><b>${esc(g.name)}</b><small>${n}</small></span></span></span></button>`}).join('')}</div><p class="toy-note" aria-live="polite">Turn them over.</p>`;
    for(const c of $$('.tc',el)){
      c.onclick=()=>{const g=five[+c.dataset.i];if(!c.classList.contains('up')){c.classList.add('up');open++;const [k,n]=rarity(g);k==='legend'||k==='epic'?good():pop(.8+open*.12);c.setAttribute('aria-label',`${g.name}, ${n}. Keep it`);$('.toy-note',el).textContent=open<5?`${n}: ${g.name}`:'Tap the card you want to keep.';return}
        if(open<5){$('.toy-note',el).textContent='Turn the rest first. It might get better.';return}if(kept)return;kept=true;for(const o of $$('.tc',el))o.classList.toggle('gone',o!==c);setTimeout(()=>!dead&&ctx.win(g),calm()?0:480)};
      c.onpointermove=e=>{if(e.pointerType==='touch'||calm())return;const r=c.getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;c.style.setProperty('--rx',`${-y*22}deg`);c.style.setProperty('--ry',`${x*26}deg`);c.style.setProperty('--sx',`${50+x*90}%`)};c.onpointerleave=()=>{c.style.setProperty('--rx','0deg');c.style.setProperty('--ry','0deg')};
    }
  }
  ctx.key=k=>{if(k!==' ')return;const down=$$('.tc:not(.up)',el)[0];(down||(!$('.tc',el)&&pack))?.click?.();return true};
  return()=>{dead=true};
}};
