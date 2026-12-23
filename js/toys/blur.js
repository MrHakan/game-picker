// Mystery cover: a handful of pixels. Take the risk now, or look closer for clues.
import * as core from '../core.js';
import {MOODS} from '../core.js';
import {$,esc,coverPicture,drawCover,fitCanvas,calm,wait} from '../ui.js';
import {pop,swish} from '../sfx.js';
const STEPS=[5,9,16,34,300];
export default {id:'blur',name:'Mystery cover',line:'Take the risk now, or look closer.',need:1,mount(el,ctx){
  const {game:g,chance}=core.choose(ctx.games),i=core.info(g),c=core.criticScore(g);let step=0,im=null,dead=false;
  const clues=[`Plays in ${core.SESSION_TEXT[i.session]}, ${g.hours?`${core.hoursText(g.hours)} played`:'never launched'}`,c!=null?`Critics gave it ${c}`:g.rating!=null?`Players gave it ${g.rating.toFixed(0)}%`:'Nobody has rated it',`It is ${[...i.moods].filter(m=>MOODS[m]).slice(0,2).map(m=>MOODS[m].toLowerCase()).join(' and ')||'hard to pin down'}`,`Its name starts with “${esc(g.name.replace(/^the /i,'')[0])}”`];
  el.innerHTML=`<div class="blur"><canvas aria-label="A pixelated cover"></canvas><div><ul class="clues" aria-live="polite"><li>${clues[0]}</li></ul><div class="mind-a"><button class="sail" type="button" id="take">Play it, whatever it is</button><button class="btn" type="button" id="closer">Look closer</button><button class="btn" type="button" id="skip">Another one</button></div></div></div>`;
  const x=fitCanvas($('canvas',el),300,450),paint=n=>{if(!im)return;const s=document.createElement('canvas');s.width=n;s.height=Math.round(n*1.5);drawCover(s.getContext('2d'),im,0,0,s.width,s.height);x.imageSmoothingEnabled=n>100;x.clearRect(0,0,300,450);x.drawImage(s,0,0,300,450)};
  coverPicture(g).then(p=>{im=p;if(!dead)paint(STEPS[step])});
  const clue=t=>{$('.clues',el).insertAdjacentHTML('beforeend',`<li>${t}</li>`);$('.clues li:last-child',el).scrollIntoView({block:'nearest'})};
  $('#closer',el).onclick=async e=>{if(step>=4)return;const now=++step;pop(.8+now*.15);if(clues[now])clue(clues[now]);const b=e.currentTarget;for(let n=STEPS[now-1];n<STEPS[now]&&!calm()&&step===now;n+=Math.max(1,Math.round(n*.22))){paint(n);await wait(45);if(dead)return}if(step===now)paint(STEPS[now]);if(now===4){clue(`<b>${esc(g.name)}</b>`);b.remove();$('#take',el).textContent='Play it tonight'}};
  $('#take',el).onclick=()=>{if(step<4)core.setFlag('mystery');ctx.win(g,{chance,from:ctx.games.length})};$('#skip',el).onclick=()=>{swish();ctx.again()};
  ctx.key=k=>{if(k===' '){$('#closer',el)?.click();return true}};return()=>{dead=true};
}};
