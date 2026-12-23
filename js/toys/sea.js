// The Unplayed Sea: the whole library as a nautical chart, and a ship that sails to the pick.
import * as core from '../core.js';
import {GAMES,db,tonight} from '../core.js';
import {Chart,symbol} from '../chart.js';
import {$,$$,esc,plural,calm} from '../ui.js';
import {cast,ping} from '../sfx.js';
const TOKENS={margin:'margin',deep:'deep',shoal2:'shoal2',shoal1:'shoal1',dry:'dry',land:'land',land2:'land2',land3:'land3',ink:'ink',ink2:'ink2',contour:'contour',ridge:'ridge',halo:'halo',sea:'sea',sheet:'sheet',magenta:'magenta',magentaText:'magenta-text',onMagenta:'on-magenta'};
export const chartColors=()=>{const css=getComputedStyle(document.documentElement),C={};for(const [k,n] of Object.entries(TOKENS))C[k]=css.getPropertyValue('--'+n).trim();return C};
export const markOf=g=>core.statusOf(g)==='dropped'?'wreck':core.isJailed(g)?'jail':core.statusOf(g)==='finished'?'done':db.favs.has(g.appid)?'fav':db.pins.has(g.appid)?'pin':null;
export default {id:'sea',name:'The Unplayed Sea',line:'Your library as a sea chart. Played games are land. Set sail and see where you end up.',need:2,wide:true,mount(el,ctx){
  el.innerHTML=`<div class="sea"><canvas tabindex="0" aria-label="A chart with one sounding per game. The same games are listed under Library."></canvas><p class="sea-now" id="passing" aria-live="polite" hidden></p><div class="chart-tools"><button type="button" id="zoomIn" aria-label="Zoom in">+</button><button type="button" id="zoomOut" aria-label="Zoom out">−</button><button type="button" id="whole" hidden>Whole chart</button></div></div>
    <div class="toy-actions"><button class="sail" type="button" id="sail">Set sail</button><button class="btn" type="button" id="skip" hidden>Skip to landfall</button></div>
    <details class="key"><summary>How to read this chart</summary><ul>
      <li><i class="sw land"></i><span><b>Land</b> is games you played for 2 hours or more. The number is hours, and more hours make higher ground.</span></li><li><i class="sw dry"></i><span><b>Foreshore</b> is games you tried for less than 2 hours. The underlined number is the player rating.</span></li>
      <li><i class="sw shoal"></i><span><b>Shallow water</b> is games you never launched that have good odds of suiting you.</span></li><li><i class="sw deep"></i><span><b>Deep water</b> is games you never launched and might never miss.</span></li><li><i class="sw ring"></i><span><b>Ringed</b> games are on this trip’s shortlist. Faint ones are not in the deck.</span></li><li class="syms">${[['fav','favorite'],['pin','pinned'],['done','finished'],['wreck','dropped'],['jail','in Game Jail']].map(([k,t])=>`<span class="sym"><canvas width="66" height="66" data-sym="${k}"></canvas>${t}</span>`).join('')}</li></ul></details>`;
  const chart=new Chart($('.sea canvas',el),{games:GAMES,regionOf:core.regionOf,hoursOf:core.charted,marks:markOf,reduced:calm,onTap:g=>{if(trip)return;chart.showGame(g);$('#whole',el).hidden=false;ctx.open(g)}}),C=chartColors();let trip=null,dead=false;
  $$('.syms canvas',el).forEach(c=>{const x=c.getContext('2d'),k=c.dataset.sym;x.scale(3,3);symbol(x,k,k==='fav'?8:11,k==='fav'?8:11,7.5,C)});
  const list=core.draw(ctx.games,tonight.size==='all'?ctx.games.length:+tonight.size);chart.setTheme(C);chart.setTrack(db.history.map(h=>core.gameById(h.appid)).filter(Boolean));chart.fade.clear();chart.inRange=new Set(ctx.games.map(g=>g.appid));chart.setShortlist(list.length>60?[]:list);
  chart.onMove=()=>{$('#whole',el).hidden=chart.isHome()};$('#zoomIn',el).onclick=()=>chart.zoomBy(1.7);$('#zoomOut',el).onclick=()=>chart.zoomBy(1/1.7);$('#whole',el).onclick=()=>{chart.goHome();$('#whole',el).hidden=true};
  async function sail(){
    if(trip)return;const {game,chance}=core.choose(list),now=$('#passing',el);trip=new AbortController();$('#sail',el).disabled=true;$('#skip',el).hidden=false;now.hidden=false;now.textContent=`Out among ${plural(list.length,'game')}`;cast();el.scrollIntoView?.({block:'start',behavior:calm()?'auto':'smooth'});
    await chart.voyage(core.shuffled(list.filter(g=>g!==game)).slice(0,Math.min(4,list.length-1)),game,{signal:trip.signal,onPass:g=>{now.innerHTML=`Passing <b>${esc(g.name)}</b>`;ping()}});if(dead)return;now.innerHTML=`Landfall: <b>${esc(game.name)}</b>`;$('#skip',el).hidden=true;$('#whole',el).hidden=false;setTimeout(()=>!dead&&ctx.win(game,{chance,from:list.length}),calm()?0:1050);
  }
  $('#sail',el).onclick=sail;$('#skip',el).onclick=()=>trip?.abort();document.fonts.load('oblique 12deg 700 12px "Commissioner Flair"').then(()=>chart.draw());
  ctx.key=k=>{if(k===' ')sail();else if(k==='+'||k==='=')chart.zoomBy(1.7);else if(k==='-')chart.zoomBy(1/1.7);else if(k==='0')chart.goHome();else return;return true};
  return()=>{dead=true;trip?.abort();cancelAnimationFrame(chart.flight)};
}};
