// Mind reader: always asks the question that splits what is left most evenly, then guesses.
import * as core from '../core.js';
import {$,$$,esc,cover,stampOf,calm,wait} from '../ui.js';
import {pop,good,swish} from '../sfx.js';
const m=(g,k)=>core.info(g).moods.has(k),t=(g,...k)=>k.some(x=>core.info(g).steam.has(x));
const ASK=[
  ['Is anyone playing with you?',g=>m(g,'multi')],['Do you want to care about the characters?',g=>m(g,'story')],['Should you be in bed soon?',g=>core.info(g).session==='quick'],['Do you want it to hurt a little?',g=>m(g,'souls')||t(g,'Difficult')],
  ['Lights off, headphones on?',g=>m(g,'horror')],['Do you want to plan three moves ahead?',g=>m(g,'strategy')],['Would you rather unwind than win?',g=>m(g,'chill')],['Do you want a gun in your hands?',g=>t(g,'FPS','Shooter','Third-Person Shooter')],
  ['Do you want to get lost somewhere?',g=>m(g,'explore')],['Do you want to build something?',g=>m(g,'sandbox')],['Something you have never even opened?',g=>g.hours===0],['Do you trust the critics tonight?',g=>(core.criticScore(g)??0)>=82],
  ['In the mood for something old?',g=>t(g,'Classic','Retro','Old School',"1990's")||g.appid<30000],['Is space calling?',g=>t(g,'Space','Sci-fi')],['Do pixels make you happy?',g=>t(g,'Pixel Graphics','2D')],['Swords and dragons?',g=>t(g,'Fantasy','Medieval','Dark Fantasy','Magic')],
  ['Do you want to laugh?',g=>t(g,'Funny','Comedy','Dark Humor')],['Do you want your brain teased?',g=>t(g,'Puzzle','Logic')],['Do you want to sit behind a wheel?',g=>t(g,'Driving','Racing','Automobile Sim')],['Is a world with zombies fine?',g=>t(g,'Zombies','Post-apocalyptic')],['Should it be fast?',g=>t(g,'Fast-Paced','Bullet Hell','Hack and Slash','Arena Shooter')]
].map(([q,f])=>({q,f}));
export default {id:'mind',name:'Mind reader',line:'Up to seven questions. Then it tells you what you want.',need:4,mount(el,ctx){
  let w=new Map(ctx.games.map(g=>[g,Math.sqrt(core.weight(g))])),asked=new Set(),n=0,dead=false,busy=false,no=new Set();const board=core.draw(ctx.games,24);
  const total=()=>[...w.values()].reduce((a,b)=>a+b,0),ranked=()=>[...w].filter(([g])=>!no.has(g)).sort((a,b)=>b[1]-a[1]);
  function next(){
    if(dead)return;busy=false;const T=total(),top=ranked()[0];let best=null,gap=.39;for(const a of ASK){if(asked.has(a))continue;let y=0;for(const [g,v] of w)if(a.f(g))y+=v;const d=Math.abs(y/T-.5)+Math.random()*.06;if(d<gap){gap=d;best=a}}
    if(n>=7||!best||top[1]/T>.3)return guess();asked.add(best);n++;
    el.innerHTML=`<div class="mind"><p class="toy-note">Question ${n} of up to 7</p><h3 class="mind-q" tabindex="-1">${best.q}</h3><div class="mind-a"><button class="sail" type="button" data-a="1">Yes</button><button class="sail alt" type="button" data-a="-1">No</button><button class="btn" type="button" data-a="0">Don’t care</button></div><div class="mind-board" aria-hidden="true">${board.map(g=>cover(g,'mini')).join('')}</div></div>`;shade();
    for(const b of $$('[data-a]',el))b.onclick=()=>answer(best,+b.dataset.a);
  }
  const shade=()=>{const max=ranked()[0]?.[1]||1;$$('.mind-board .cover',el).forEach((c,i)=>{const v=(w.get(board[i])||0)/max;c.style.opacity=.08+.92*Math.min(1,v*1.4);c.style.transform=`scale(${.72+.28*Math.min(1,v*1.4)})`})};
  async function answer(a,v){if(busy||dead)return;busy=true;v?pop(v>0?1.2:.8):swish();if(v)for(const [g,x] of w)w.set(g,x*(a.f(g)===(v>0)?1:.12));shade();await wait(calm()?0:420);next()}
  function guess(){
    const r=ranked().slice(0,3);if(!r.length)return ctx.again();const g=core.choose(r.map(x=>x[0])).game,sure=Math.round(100*Math.min(.97,.45+(w.get(g)/total())*1.5));good();
    el.innerHTML=`<div class="mind">${n?`<p class="toy-note">${n} question${n===1?'':'s'} later</p>`:''}<h3 class="mind-q">You want ${esc(g.name)}.</h3><div class="mind-guess">${cover(g,'',true)}${stampOf(g)}</div><p class="toy-note">${sure}% sure. ${sure>75?'Do not argue.':'Prove me wrong.'}</p><div class="mind-a"><button class="sail" type="button" id="yes">That’s the one</button><button class="btn" type="button" id="no">No, guess again</button></div></div>`;
    $('#yes',el).onclick=()=>ctx.win(g);$('#no',el).onclick=()=>{no.add(g);w.set(g,0);if(no.size%3===0&&n<14){n=Math.max(0,n-2);next()}else guess()};
  }
  next();ctx.key=k=>{const b=$(`[data-a="${{y:1,ArrowRight:1,n:-1,ArrowLeft:-1,ArrowDown:0}[k]}"]`,el);if(b){b.click();return true}};
  return()=>{dead=true};
}};
