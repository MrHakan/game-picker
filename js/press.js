// The critics page: your library, ranked by whichever outlet you trust.
import * as core from './core.js';
import {GAMES,OUTLETS} from './core.js';
import {$,$$,esc,plural,cover,stamp,stampOf} from './ui.js';
import {open,win} from './sheet.js';
import {shelf} from './home.js';
const TOP=['Edge','PC Gamer','Eurogamer','GameSpot','Game Informer','The Guardian','Polygon','GamesRadar+','Giant Bomb','Destructoid'],FIRST=12;
const state={who:-1,fresh:true,limit:30,all:false},crit=core.criticScore;
export function press(el,app){
  const reviewed=GAMES.filter(g=>crit(g)!=null),count=OUTLETS.map((n,i)=>[i,n,GAMES.filter(g=>core.outletScore(g,i)).length]).filter(x=>x[2]>=12).sort((a,b)=>(TOP.includes(b[1])-TOP.includes(a[1]))||b[2]-a[2]);
  const mine=[...GAMES].filter(g=>g.hours>=20&&crit(g)!=null).sort((a,b)=>b.hours-a.hours).slice(0,14),harsh=GAMES.filter(g=>crit(g)!=null&&g.rating!=null&&crit(g)-g.rating>=8).sort((a,b)=>(crit(b)-b.rating)-(crit(a)-a.rating)).slice(0,14);
  el.innerHTML=`<header class="view-head"><h2>Critics</h2><p>${reviewed.length} of your games have a critics’ score. IGN is left out. Choose whose taste to borrow.</p></header>
    <div class="chips outlets-pick" role="group" aria-label="Outlet"><button type="button" class="chip" data-who="-1">All of them <small>${reviewed.length}</small></button>${count.map(([i,n,c],k)=>`<button type="button" class="chip" data-who="${i}" ${k>=FIRST&&!state.all&&state.who!==i?'hidden':''}>${esc(n)} <small>${c}</small></button>`).join('')}${state.all?'':`<button type="button" class="chip" id="allOutlets">${count.length-FIRST} more</button>`}</div>
    <div class="list-bar"><label class="switch"><input type="checkbox" id="fresh" ${state.fresh?'checked':''}><span>Only games I have barely touched</span></label><button class="btn" type="button" id="luck">Pick from the top 20</button></div>
    <ol class="ranking" id="ranking"></ol>
    ${shelf('What critics thought of your favorites','Your most played games, and whether you were supposed to like them.',mine,g=>`${Math.round(g.hours)} h`)}
    ${shelf('Critics liked these more than players did','Worth a try if you side with reviewers.',harsh,g=>`Players ${g.rating.toFixed(0)}%`)}
    <p class="src">Outlet scores come from the review tables of Wikipedia articles (CC BY-SA 4.0), averages from OpenCritic and Metacritic. With three or more outlets the score is their plain average; with fewer it leans on the aggregators.</p>`;
  let top=[];
  const draw=()=>{
    for(const b of $$('[data-who]',el)){const on=+b.dataset.who===state.who;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)}
    const score=g=>state.who<0?crit(g):core.outletScore(g,state.who)?.[2]??null,list=GAMES.filter(g=>score(g)!=null&&g.wheelEligible&&(!state.fresh||g.hours<2&&!['finished','dropped'].includes(core.statusOf(g)))).sort((a,b)=>score(b)-score(a)||(crit(b)??0)-(crit(a)??0)||(b.rating||0)-(a.rating||0));top=list.slice(0,20);
    $('#ranking',el).innerHTML=list.slice(0,state.limit).map((g,i)=>{const o=state.who<0?null:core.outletScore(g,state.who),s=core.criticsOf(g).s||[];return `<li><button type="button" class="rank" data-open="${g.appid}"><em>${i+1}</em>${cover(g)}<span><b>${esc(g.name)}</b><small>${o?`Everyone: ${crit(g)??'not enough reviews'}`:s.slice(0,3).map(x=>`${esc(OUTLETS[x[0]])} ${esc(x[1])}`).join(', ')||'From review aggregators'}. ${core.hoursText(g.hours)}</small></span>${o?`<strong class="mark-score">${esc(o[1])}</strong>`:stamp(crit(g))}</button></li>`}).join('')+(list.length>state.limit?`<li class="more-li"><button class="btn" type="button" id="more">Show ${Math.min(30,list.length-state.limit)} more</button></li>`:'')||'<li class="empty">Nothing here. Turn off “barely touched” to see the rest.</li>';
    $('#luck',el).disabled=!top.length;
  };
  $('#fresh',el).onchange=e=>{state.fresh=e.target.checked;draw()};$('#luck',el).onclick=()=>{const c=core.choose(top);win(c.game,{chance:c.chance,from:top.length})};
  el.onclick=e=>{const w=e.target.closest('[data-who]'),o=e.target.closest('[data-open]');if(w){state.who=+w.dataset.who;state.limit=30;draw()}else if(o)open(core.gameById(o.dataset.open));else if(e.target.id==='allOutlets'){state.all=true;e.target.hidden=true;for(const b of $$('[data-who]',el))b.hidden=false}else if(e.target.id==='more'){const n=state.limit;state.limit+=30;draw();$$('.rank',el)[n]?.focus({preventScroll:true})}};
  draw();
}
