// Slot machine: three pulls. Hold what you like, spin the rest, then take one.
import * as core from '../core.js';
import {$,$$,esc,plural,cover,stampOf,calm,wait} from '../ui.js';
import {tick,thud,cast,good} from '../sfx.js';
export default {id:'slots',name:'Slot machine',line:'Three pulls. Hold what you like and spin the rest.',need:6,mount(el,ctx){
  let pulls=3,now=[null,null,null],held=[false,false,false],busy=false,dead=false;const deck=()=>core.draw(ctx.games.filter(g=>!now.includes(g)),24);
  el.innerHTML=`<div class="slot"><div class="slot-top"><b>Backlog Bandit</b><span id="lamps">${'<i class="on"></i>'.repeat(3)}</span></div><div class="reels">${[0,1,2].map(i=>`<button type="button" class="reel" data-r="${i}" aria-label="Reel ${i+1}" disabled><span class="tape"><span class="cover blank-cover"><em>?</em></span></span></button>`).join('')}</div><div class="holds">${[0,1,2].map(i=>`<button class="btn hold" type="button" data-h="${i}" aria-pressed="false" disabled>Hold</button>`).join('')}</div><button class="lever" type="button" id="lever" aria-label="Pull the lever"><i></i></button></div><div class="toy-actions"><button class="sail" type="button" id="pull">Pull the lever</button></div><p class="toy-note" aria-live="polite">3 pulls left</p>`;
  const reels=$$('.reel',el),holds=$$('.hold',el),note=$('.toy-note',el);
  const word=(i,t)=>{holds[i].textContent=t;holds[i].setAttribute('aria-label',`${t}: ${now[i].name}`)};
  async function pull(){
    if(busy||dead||!pulls||held.every(Boolean))return;busy=true;pulls--;cast();$('#lever',el).classList.add('down');setTimeout(()=>$('#lever',el)?.classList.remove('down'),420);$('#pull',el).disabled=true;holds.forEach(h=>h.disabled=true);$('#lamps',el).innerHTML=[0,1,2].map(i=>`<i class="${i<pulls?'on':''}"></i>`).join('');
    const pool=deck(),share=Math.max(1,Math.floor(pool.length/held.filter(h=>!h).length)),spinners=reels.map(async(r,i)=>{
      if(held[i])return;const g=core.choose(pool.splice(0,share)).game,strip=$('.tape',r),filler=core.shuffled(ctx.games).slice(0,calm()?1:9+i*4),h=r.clientHeight,old=now[i];
      strip.innerHTML=[g,...filler].map(x=>cover(x,'',true)).join('')+(old?cover(old,'',true):'<span class="cover blank-cover"><em>?</em></span>');now[i]=g;const n=filler.length+1,ms=calm()?60:1100+i*620;
      const t=setInterval(()=>dead?clearInterval(t):tick(.7+i*.15),95);strip.animate([{transform:`translateY(${-n*h}px)`},{transform:'translateY(6px)',offset:.94},{transform:'translateY(0)'}],{duration:ms,easing:'cubic-bezier(.16,.6,.3,1)'});await wait(ms);clearInterval(t);if(dead)return;thud();strip.innerHTML=cover(g,'',true)+stampOf(g);r.title=g.name;r.disabled=false;r.setAttribute('aria-label',`Take ${g.name} now`);
    });await Promise.all(spinners);if(dead)return;busy=false;
    if(pulls){holds.forEach((h,i)=>{h.disabled=false;word(i,held[i]?'Held':'Hold')});$('#pull',el).disabled=false;$('#pull',el).textContent='Pull again';note.innerHTML=`${plural(pulls,'pull')} left. Or tap a cover to take it now.<span class="visually-hidden"> Showing ${now.map(g=>esc(g.name)).join(', ')}.</span>`}
    else{good();note.innerHTML=`No more pulls. Tap the one you are playing.<span class="visually-hidden"> Showing ${now.map(g=>esc(g.name)).join(', ')}.</span>`;$('#pull',el).textContent='Start over';$('#pull',el).disabled=false;$('#pull',el).onclick=ctx.again;holds.forEach((h,i)=>{h.disabled=false;word(i,'Take it');h.removeAttribute('aria-pressed');h.onclick=()=>ctx.win(now[i])})}
  }
  holds.forEach((h,i)=>h.onclick=()=>{held[i]=!held[i];h.setAttribute('aria-pressed',held[i]);word(i,held[i]?'Held':'Hold');$('#pull',el).disabled=held.every(Boolean);tick(1.4)});
  reels.forEach((r,i)=>r.onclick=()=>!busy&&now[i]&&ctx.win(now[i]));$('#pull',el).onclick=pull;$('#lever',el).onclick=pull;ctx.key=k=>{if(k===' '){pull();return true}};
  return()=>{dead=true};
}};
