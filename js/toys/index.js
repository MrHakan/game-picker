// The toy box. Each toy: {id, name, line, need, mount(el, ctx)} and mount returns a clean-up function.
import * as core from '../core.js';
import {tonight} from '../core.js';
import {$,$$,esc,plural,cover,icon,stampOf} from '../ui.js';
import {bus,summary} from '../tonight.js';
import {open,win,setAgain} from '../sheet.js';
import wheel from './wheel.js';import swipe from './swipe.js';import knockout from './knockout.js';import pack from './pack.js';import slots from './slots.js';import claw from './claw.js';import drop from './drop.js';import mind from './mind.js';import duel from './duel.js';import blur from './blur.js';import sea from './sea.js';import hourglass from './hourglass.js';
export const TOYS=[knockout,wheel,pack,swipe,hourglass,claw,mind,drop,duel,slots,blur,sea];

/* The picture on each box, made of your own covers. */
const PICTURE={
  knockout:g=>`<div class="p-duo">${cover(g[0])}<em>or</em>${cover(g[1])}</div>`,
  wheel:g=>`<div class="p-wheel">${g.slice(0,8).map((x,i)=>`<i style="--i:${i}">${cover(x)}</i>`).join('')}<b></b></div>`,
  pack:()=>'<div class="p-pack"><span class="pack mini-pack"><span class="pack-top"></span><span class="pack-body"><b>Backlog</b></span></span></div>',
  swipe:g=>`<div class="p-stack">${g.slice(0,3).map(x=>cover(x)).join('')}</div>`,
  claw:g=>`<div class="p-claw"><svg viewBox="0 0 80 70" aria-hidden="true"><path d="M40 0v26M31 26h18v10H31zM33 36 18 50l5 16M47 36l15 14-5 16"/></svg>${g.slice(0,5).map((x,i)=>`<i style="--i:${i}">${cover(x)}</i>`).join('')}</div>`,
  mind:()=>'<div class="p-mind"><i></i><b>?</b></div>',
  drop:g=>`<div class="p-drop"><div class="p-pegs"></div><i></i><div>${g.slice(0,4).map(x=>cover(x)).join('')}</div></div>`,
  duel:g=>`<div class="p-duel">${stampOf(g.find(x=>(core.criticScore(x)??0)>=85)||g[0],'big')||'<span class="stamp big" style="--p:92"><b>92</b></span>'}<span class="stamp big" style="--p:64"><b>?</b></span></div>`,
  slots:g=>`<div class="p-slots">${g.slice(0,3).map(x=>cover(x)).join('')}</div>`,
  blur:()=>'<div class="p-blur"></div>',
  hourglass:()=>'<div class="p-hour"><svg viewBox="0 0 80 110" aria-hidden="true"><path class="g" d="M14 10c-2 26 21 32 21 45s-23 19-21 45h52c2-26-21-32-21-45s23-19 21-45z"/><path class="s" d="M22 31c5 11 14 15 16 22h4c2-7 11-11 16-22zM17 98c2-13 16-17 23-23 7 6 21 10 23 23zM39 52h2v26h-2z"/><path class="f" d="M8 4h64v8H8zM8 98h64v8H8z"/></svg></div>',
  sea:()=>'<div class="p-sea"><svg viewBox="0 0 120 80" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path class="s1" d="M-5 30C10 8 35 4 52 18s8 30-6 44S-8 80-8 60z"/><path class="d" d="M0 34C12 18 32 14 44 24s6 22-4 32-34 16-40 4z"/><path class="l" d="M6 38c8-12 24-14 31-7s3 16-5 22-24 8-28 0z"/><path class="s1" d="M76 58c6-14 26-18 40-10v40H84c-10-6-14-18-8-30z"/><path class="d" d="M84 62c6-10 20-12 34-6v30H92c-8-4-12-14-8-24z"/><path class="c" d="M30 66C52 78 60 40 74 34s22-2 26-14"/><path class="b" d="m96 24 8-9 2 12z"/></svg></div>'
};
export const toyBox=(games,skip)=>`<div class="toybox">${TOYS.filter(t=>t.id!==skip).map(t=>`<a class="toy t-${t.id}" href="#play/${t.id}"><span class="toy-art" aria-hidden="true">${games.length>7?PICTURE[t.id](core.shuffled(games)):''}</span><span class="toy-label"><b>${t.name}</b><small>${t.line}</small></span></a>`).join('')}</div>`;

export function playPage(el,id,app){
  const toy=TOYS.find(t=>t.id===id)||TOYS[0];let stop=()=>{},ctx=null,won=null,read=null;
  el.innerHTML=`<header class="play-head t-${toy.id}"><a class="btn icon" href="#home" aria-label="Back to all toys">${icon('back')}</a><div><h2>${toy.name}</h2><p>${toy.line}</p></div></header>
    <div class="deckbar"><label class="inline-field"><span>Playing with</span><select id="deck" aria-label="Playing with"></select></label><span id="deckNote"></span><button class="btn small" type="button" id="tune">${icon('tune')}Change</button></div>
    <div class="stage t-${toy.id}${toy.wide?' wide':''}" id="stage"></div><section class="others"><h3>Try another</h3>${toyBox(core.draw(core.GAMES.filter(g=>g.wheelEligible&&g.rating>80),14),toy.id)}</section>`;
  const start=()=>{
    stop();won=read=null;if(!core.deckNames().some(([k])=>k===tonight.deck)){tonight.deck='tonight';core.saveTonight()}/* its collection was deleted */const games=core.deck(),stage=$('#stage',el);stage.innerHTML='';
    $('#deck',el).innerHTML=core.deckNames().map(([k,n])=>`<option value="${esc(k)}" ${tonight.deck===k?'selected':''}>${esc(n)} (${core.deck(k).length})</option>`).join('');
    $('#deckNote',el).textContent=tonight.deck==='tonight'&&summary()!=='anything goes'?summary():'';$('#tune',el).hidden=tonight.deck!=='tonight';
    if(games.length<toy.need){stop=()=>{};ctx=null;stage.innerHTML=`<div class="toy-end"><h3>${games.length?`Only ${plural(games.length,'game')} in this deck.`:'This deck is empty.'}</h3><p>${toy.name} needs at least ${toy.need}. Pick another deck${tonight.deck==='tonight'?' or loosen what you asked for':''}.</p><button class="sail small" type="button">${tonight.deck==='tonight'?'Loosen it':'Use tonight’s range'}</button></div>`;$('button',stage).onclick=()=>{if(tonight.deck==='tonight')app.tune(start);else{tonight.deck='tonight';core.saveTonight();start()}};return}
    ctx={games,win:(g,o)=>{won=g;win(g,o)},open:g=>{read=g;open(g)},again:start};setAgain(start);stop=toy.mount(stage,ctx)||(()=>{});
  };
  $('#deck',el).onchange=e=>{tonight.deck=e.target.value;core.saveTonight();start()};$('#tune',el).onclick=()=>{stop();stop=()=>{};app.tune(start)}; // whatever was running belongs to the old choice
  // Back from a pick: a fresh round is waiting. The wheel can simply be spun again.
  const closed=()=>{if((won&&!toy.keeps)||[won,read].some(g=>g&&core.isCooling(g)))start();if(document.activeElement===document.body||!document.activeElement)$('#stage .sail:not(:disabled)',el)?.focus({preventScroll:true})};bus.addEventListener('closed',closed);
  // Tell the styles how much height is really left for the toy, whatever bars and notes are showing above it.
  const fit=()=>{const narrow=innerWidth<960;el.style.setProperty('--room',`calc(100svh - ${Math.round($('#stage',el).getBoundingClientRect().top+scrollY+(narrow?62+94:112))}px)`)},watch=new ResizeObserver(fit);
  for(const bar of [$('#sessionBanner'),$('#commitmentBar'),$('.deckbar',el),$('.play-head',el)])watch.observe(bar);fit();
  start();app.key=k=>ctx?.key?.(k);
  return()=>{watch.disconnect();el.style.removeProperty('--room');bus.removeEventListener('closed',closed);stop();setAgain(null);app.key=null};
}
