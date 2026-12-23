// Knockout: eight games, two at a time. You decide every match.
import * as core from '../core.js';
import {$,$$,esc,cover,stampOf,calm,wait} from '../ui.js';
import {thud,good} from '../sfx.js';
const ROUND={8:'Quarter-final',4:'Semi-final',2:'The final',16:'Round of 16'};
export default {id:'knockout',name:'Knockout',line:'Eight games, two at a time. You decide every match.',need:4,mount(el,ctx){
  const start=ctx.games.length>=8?8:4;let alive=core.draw(ctx.games,start),next=[],m=0,dead=false,busy=false;const tree=[alive.map(g=>g.appid)];
  const bracket=()=>{const cols=[];for(let n=start,r=0;n>=1;n/=2,r++)cols.push(`<div>${Array.from({length:n},(_,i)=>{const id=(r===0?tree[0]:r<tree.length?tree[r]:r===tree.length?next.map(g=>g.appid):[])[i],g=id&&core.gameById(id);return g?`<i class="${(r<tree.length-0&&tree[r+1]&&!tree[r+1].includes(id))?'out':''}">${cover(g,'mini')}</i>`:'<i></i>'}).join('')}</div>`);return `<div class="bracket" aria-hidden="true">${cols.join('')}</div>`};
  function show(){
    if(dead)return;const [a,b]=[alive[m*2],alive[m*2+1]];busy=false;
    el.innerHTML=`<p class="toy-note"><b>${ROUND[alive.length]}</b>${alive.length>2?`, match ${m+1} of ${alive.length/2}`:''}</p><div class="versus">${[a,b].map((g,i)=>`<button type="button" class="fighter ${i?'right':'left'}" data-i="${i}">${cover(g,'',true)}<span>${stampOf(g)}<b>${esc(g.name)}</b><small>${[g.hours?core.hoursText(g.hours)+' in':'Never launched',(g.tags||[])[0]].filter(Boolean).map(esc).join(', ')}</small></span></button>`).join('<em>or</em>')}</div>${bracket()}`;
    for(const x of $$('.fighter',el))x.onclick=()=>choose(+x.dataset.i);
  }
  async function choose(i){
    if(busy||dead)return;busy=true;const g=alive[m*2+i],f=$$('.fighter',el);thud();f[i].classList.add('wins');f[1-i].classList.add('falls');next.push(g);await wait(calm()?80:620);if(dead)return;
    if(++m*2>=alive.length){alive=next;tree.push(next.map(g=>g.appid));next=[];m=0;if(alive.length===1){el.innerHTML=`<p class="toy-note"><b>${esc(alive[0].name)}</b> beat everyone.</p>${bracket()}`;return ctx.win(alive[0])}good()}
    show();
  }
  show();ctx.key=k=>{if(k==='ArrowLeft'||k==='ArrowRight'){choose(k==='ArrowLeft'?0:1);return true}};
  return()=>{dead=true};
}};
