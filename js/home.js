// Front page: a wall of your own covers that follows what you ask for, the toy box, and shelves picked by critics.
import * as core from './core.js';
import {GAMES} from './core.js';
import {$,$$,esc,plural,cover,stampOf,calm,wait,coverPicture} from './ui.js';
import {node,range,bus} from './tonight.js';
import {open,win,setAgain} from './sheet.js';
import {toyBox} from './toys/index.js';
import {cast,tick} from './sfx.js';

export const card=(g,note)=>`<button type="button" class="pick-card" data-open="${g.appid}">${cover(g)}${stampOf(g)}<b>${esc(g.name)}</b>${note?`<small>${note}</small>`:''}</button>`;
export const shelf=(title,line,games,note=()=>'')=>games.length<4?'':`<section class="shelf"><h3>${title}</h3><p>${line}</p><div class="rail">${games.map(g=>card(g,note(g))).join('')}</div></section>`;
const crit=core.criticScore,byCritics=(a,b)=>crit(b)-crit(a),fresh=g=>g.wheelEligible&&!core.isCooling(g)&&!['finished','dropped'].includes(core.statusOf(g));
/* A different handful each day, best first. */
function daily(list,n,key){const seed=[...core.dayKey()+key].reduce((a,c)=>Math.imul(a,31)+c.charCodeAt(0)|0,7);return list.map(g=>[Math.imul(g.appid^seed,2654435761)>>>0,g]).sort((a,b)=>a[0]-b[0]).slice(0,n).map(x=>x[1]).sort(byCritics)}

export function home(el,app){
  const never=GAMES.filter(g=>core.statusOf(g)==='unplayed').length,loved=GAMES.filter(g=>fresh(g)&&core.statusOf(g)==='unplayed'&&crit(g)>=86),short=GAMES.filter(g=>fresh(g)&&g.hours<1&&crit(g)>=75&&core.lengthFits(g,'evening')),nearly=daily(GAMES.filter(g=>fresh(g)&&core.nearlyDone(g)),14,'nearly'),
    veteran=core.shuffled([...GAMES].sort((a,b)=>b.hours-a.hours).slice(0,14).filter(g=>core.similarTo(g,6).length>=6))[0],like=veteran?core.similarTo(veteran,14,g=>fresh(g)&&g.hours<2):[],
    split=GAMES.filter(g=>fresh(g)&&crit(g)!=null&&g.rating!=null&&g.rating-crit(g)>=14&&g.hours<3).sort((a,b)=>(b.rating-crit(b))-(a.rating-crit(a))).slice(0,30),day=core.dailyGame();
  el.innerHTML=`<section class="hero"><div class="wall" aria-hidden="true">${'<div class="wall-row"></div>'.repeat(4)}</div>
      <div class="hero-card"><h2>${plural(GAMES.length,'game')}, ${never} never opened. Let’s fix one tonight.</h2><div id="planSlot"></div><div class="sail-row"><button class="sail" type="button" id="justPick">Just pick one</button><a class="btn" href="#toys" id="toToys">Make it a game</a></div></div></section>
    <section class="toys" id="toybox"><h2>How do you want to choose?</h2><p class="lead">Every toy plays with the games you just asked for, or with any deck you pick inside.</p>${toyBox(core.draw(range.length>12?range:GAMES.filter(g=>g.rating>85),16))}</section>
    ${shelf('Critics loved these. You never opened them.','Scores from Edge, PC Gamer, Eurogamer, GameSpot and others. IGN is not among them.',daily(loved,14,'loved'),g=>{const s=core.criticsOf(g).s;return s?.length?`${esc(core.OUTLETS[s[0][0]])} ${esc(s[0][1])}`:'Never launched'})}
    ${shelf('Good for a single evening','Reviewers gave these 75 or more, and the typical player spends four and a half hours or less with them.',daily(short,14,'short'),g=>`About ${core.lengthText(core.lengthOf(g).hours)}`)}
    ${shelf('You are probably close to the end','You have spent nearly as long on these as the typical player, and never called them finished.',nearly,g=>`${core.hoursText(g.hours)} of about ${core.lengthText(core.lengthOf(g).hours)}`)}
    ${veteran?shelf(`Because you put ${Math.round(veteran.hours)} hours into ${esc(veteran.name)}`,'The closest things you own and have barely touched.',like,g=>core.sharedTags(veteran,g,2).map(esc).join(', ')):''}
    ${shelf('Critics shrugged, players did not','The biggest gaps between reviews and Steam players.',daily(split,14,'split'),g=>`Players ${g.rating.toFixed(0)}%`)}
    <section class="today"><h3>Today’s game</h3><button type="button" class="today-card" data-open="${day.appid}">${cover(day)}<span><b>${esc(day.name)}</b><small>One game a day, the same all day. ${esc(core.reasons(day)[0])}</small></span></button></section>`;
  $('#planSlot',el).append(node);el.onclick=e=>{const o=e.target.closest('[data-open]');if(o&&!busy)open(core.gameById(o.dataset.open))};
  $('#toToys',el).onclick=e=>{e.preventDefault();$('#toybox',el).scrollIntoView({behavior:calm()?'auto':'smooth'})};

  /* The wall */
  const rows=$$('.wall-row',el),runs=[];let busy=false,gone=false,changed=false,timer;
  const fill=()=>{const need=9,src=range.length?range:GAMES,pickd=core.shuffled(src).slice(0,rows.length*need);rows.forEach((r,i)=>{let part=pickd.slice(i*need,i*need+need);if(part.length<need)part=Array.from({length:need},(_,j)=>src[(i*need+j)%src.length]);r.innerHTML=[...part,...part].map(g=>cover(g,'',i<2)).join('')});
    rows.forEach((r,i)=>{if(runs[i]||calm())return;runs[i]=r.animate([{transform:'translateX(0)'},{transform:'translateX(-50%)'}],{duration:70000+i*9000,iterations:Infinity,direction:i%2?'reverse':'normal'})})};
  const onRange=()=>{changed=true;$('#justPick',el).disabled=!range.length||!!core.commitment();clearTimeout(timer);timer=setTimeout(()=>{if(busy||gone)return;const w=$('.wall',el);if(calm())return fill();w.animate([{opacity:1},{opacity:.15}],{duration:160,fill:'forwards'}).onfinish=()=>{fill();w.animate([{opacity:.15},{opacity:1}],{duration:380,fill:'forwards'})}},220)};
  fill();$('#justPick',el).disabled=!range.length||!!core.commitment();bus.addEventListener('range',onRange);
  async function justPick(){
    if(busy||!range.length)return;if(core.commitment()){win(core.gameById(core.commitment().appid));return}
    busy=true;const b=$('#justPick',el);b.disabled=true;changed=false;let {game,chance}=core.choose(range);coverPicture(game);cast();$('.hero',el).classList.add('rush');const t0=performance.now(),ms=calm()?60:2100;
    await new Promise(done=>{(function f(now){const t=Math.min(1,(now-t0)/ms),rate=t<.35?1+t/.35*34:35*(1-(t-.35)/.65)**2+.4;runs.forEach(r=>r&&(r.playbackRate=rate));if(now-(f.at||0)>60+t*170){f.at=now;tick(.9+t*.5)}t<1&&!gone?requestAnimationFrame(f):done()})(t0)});
    if(gone)return;runs.forEach(r=>r&&(r.playbackRate=1));$('.hero',el)?.classList.remove('rush');busy=false;b.disabled=false;if(changed){onRange();if(!range.length)return;({game,chance}=core.choose(range))} // you changed your mind on the way
    win(game,{chance,from:range.length});
  }
  $('#justPick',el).onclick=justPick;setAgain(justPick);app.key=k=>{if(k===' '){justPick();return true}};
  return()=>{gone=true;clearTimeout(timer);bus.removeEventListener('range',onRange);runs.forEach(r=>r?.cancel());setAgain(null);app.key=null};
}
