// Critics' duel: which of two games did the critics score higher? Five rounds, and your winners become the shortlist.
import * as core from '../core.js';
import {OUTLETS} from '../core.js';
import {$,$$,esc,cover,stamp,stampOf,calm,wait} from '../ui.js';
import {good,bad,thud} from '../sfx.js';
export default {id:'duel',name:'Critics’ duel',line:'Which one did the critics like more? Your winners become the shortlist.',need:2,mount(el,ctx){
  const known=g=>core.criticScore(g)!=null,own=ctx.games.filter(known),wide=own.length<10,src=wide?core.GAMES.filter(g=>g.wheelEligible&&known(g)&&!core.isCooling(g)):own;let round=0,right=0,streak=0,best=+core.load('sbpDuelBest',0)||0,winners=[],used=new Set(),dead=false,busy=false;
  if(src.length<4){el.innerHTML='<div class="toy-end"><h3>The critics are silent.</h3><p>None of these games has a critic score. Try another deck.</p></div>';return()=>{}}
  function show(){
    if(dead)return;if(round>=5)return end();busy=false;round++;let left=src.filter(g=>!used.has(g));if(left.length<2)left=src.filter(g=>!winners.includes(g));const a=core.draw(left,1)[0],rivals=left.filter(g=>g!==a&&Math.abs(core.criticScore(g)-core.criticScore(a))>=3),near=rivals.filter(g=>Math.abs(core.criticScore(g)-core.criticScore(a))<=16),b=core.shuffled(near.length?near:rivals.length?rivals:left.filter(g=>g!==a))[0];used.add(a);used.add(b);
    el.innerHTML=`<p class="toy-note"><b>Round ${round} of 5</b>${wide&&round===1?', from your whole library because this deck has few reviews':streak>1?`, ${streak} in a row`:''}</p><h3 class="mind-q">Which one did critics like more?</h3><div class="versus duel">${[a,b].map((g,i)=>`<button type="button" class="fighter ${i?'right':'left'}" data-id="${g.appid}">${cover(g,'',true)}<span><b>${esc(g.name)}</b><small class="quote"></small></span></button>`).join('<em>or</em>')}</div><div class="toy-actions" id="after"></div>`;
    for(const x of $$('.fighter',el))x.onclick=()=>answer(x,a,b);if(round>1)el.scrollIntoView({block:'start',behavior:'auto'});
  }
  async function answer(btn,a,b){
    if(busy||dead)return;busy=true;const hi=core.criticScore(a)>=core.criticScore(b)?a:b,ok=+btn.dataset.id===hi.appid;thud();
    for(const f of $$('.fighter',el)){const g=core.gameById(f.dataset.id),c=core.criticsOf(g),q=c.s?.length?[...c.s].sort((p,q)=>q[2]-p[2])[0]:null;f.insertAdjacentHTML('beforeend',stamp(c.c,'big'));$('.quote',f).textContent=q?`${OUTLETS[q[0]]} gave it ${q[1]}`:c.mc?`Metacritic ${c.mc}`:c.oc?`OpenCritic ${c.oc}`:'';f.classList.add(g===hi?'wins':'loses');f.onclick=null}
    await wait(350);if(dead)return;for(const f of $$('.fighter',el))f.onclick=()=>ctx.open(core.gameById(f.dataset.id)); // only now, so a double tap is not a second question
    ok?good():bad();if(ok){right++;streak++;if(streak>best){best=streak;core.save('sbpDuelBest',best)}}else streak=0;winners.push(hi);
    $('#after',el).innerHTML=`<p class="toy-note">${ok?'Right.':'Critics disagree with you.'} ${esc(hi.name)} goes on the shortlist.</p><button class="sail small" type="button">${round<5?'Next round':'See the shortlist'}</button>`;const next=$('#after button',el);next.onclick=show;next.focus({preventScroll:true});next.scrollIntoView({block:'nearest'});
  }
  function end(){
    el.innerHTML=`<div class="toy-end"><h3>${right} of 5 right.</h3><p>${right>=4?'You could review for a living.':right>=2?'About as good as a coin with taste.':'You and the critics should not share a sofa.'} Longest run so far: ${best}. These are the five they preferred. Which one is tonight?</p><div class="hand">${winners.map(g=>`<button type="button" class="pick-card" data-id="${g.appid}">${cover(g)}${stampOf(g)}<b>${esc(g.name)}</b></button>`).join('')}</div><button class="sail small" type="button" id="luck">Let luck decide</button></div>`;
    for(const b of $$('[data-id]',el))b.onclick=()=>ctx.win(core.gameById(b.dataset.id));$('#luck',el).onclick=()=>{const c=core.choose(winners);ctx.win(c.game,{chance:c.chance,from:5})};
  }
  show();ctx.key=k=>{const f=$$('.fighter',el)[{ArrowLeft:0,ArrowRight:1}[k]];if(f&&!busy){f.click();return true}};
  return()=>{dead=true};
}};
