// Routing, palette, the running clock, and everything that is not one page's own business.
import * as core from './core.js';
import {db} from './core.js';
import {$,$$,toast,plural,calm,keepFocus} from './ui.js';
import {node,refresh,bus,clearAsk} from './tonight.js';
import {open,win,close,launch} from './sheet.js';
import {home} from './home.js';
import {press} from './press.js';
import {playPage} from './toys/index.js';
import {views} from './views.js';

/* ---------- Palette ---------- */
const dark=matchMedia('(prefers-color-scheme: dark)');
const palette=()=>{const t=core.load('sbpTheme','auto');return ['day','dusk','night'].includes(t)?t:'auto'};
function applyPalette(){const t=palette();document.documentElement.dataset.palette=t==='auto'?(dark.matches?'dusk':'day'):t;$('meta[name="theme-color"]').content=getComputedStyle(document.documentElement).getPropertyValue('--margin').trim()}
const setPalette=t=>{core.save('sbpTheme',t);applyPalette()};dark.addEventListener('change',applyPalette);applyPalette();

/* ---------- Pages ---------- */
const view=$('#view'),PAGES={home,press,library:views.library,log:views.log,settings:views.settings};let page='',stop=null,sheetFor=null;
export const app={open,win,launch,refresh,palette,setPalette,toast,key:null,install:null,get range(){return core.pool()},
  go:name=>{location.hash=name},
  again(){const y=scrollY;keepFocus(view,()=>show(location.hash.slice(1)||'home',true));scrollTo(0,y)},
  tune(then){sheetFor=then;$('#tuneSlot').append(node);$('#tune-sheet').showModal()},
  tickClock};
function show(hash,same){
  const [name,sub]=hash.split('/'),next=name==='play'?'play':PAGES[name]?name:'home';stop?.();stop=null;app.key=null;view.onclick=view.oninput=null;page=next;document.body.dataset.page=next;view.innerHTML='';
  stop=(next==='play'?playPage(view,sub,app):PAGES[next](view,app))||null;
  for(const a of $$('[data-nav]'))a.dataset.nav===(next==='play'?'home':next)?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current');
  if(!same){scrollTo(0,0);if(!calm())view.animate([{opacity:.2,transform:'translateY(8px)'},{opacity:1,transform:'none'}],{duration:240,easing:'ease-out'})}
}
const tuneSheet=$('#tune-sheet');
$('.skip').onclick=e=>{e.preventDefault();view.focus();view.scrollIntoView()};
const route=()=>{const h=location.hash.slice(1);if(h.startsWith('sync=')){importLink();return}close();if(tuneSheet.open){sheetFor=null;tuneSheet.close()}show(h||'home')};
addEventListener('hashchange',route);
tuneSheet.addEventListener('close',()=>{const f=sheetFor;sheetFor=null;if(page==='home')$('#planSlot')?.append(node);f?.()});tuneSheet.addEventListener('click',e=>{if(e.target===tuneSheet||e.target.closest('[data-done]'))tuneSheet.close()});
bus.addEventListener('range',()=>{const n=core.pool().length;$('#tuneDone').textContent=n?`Play with ${plural(n,'game')}`:'Nothing fits yet';$('#tuneDone').disabled=!n});

/* ---------- Clock and commitment ---------- */
function tickClock(){
  const c=core.commitment(),a=core.activeSession();$('#commitmentBar').hidden=!c;if(c){const s=Math.ceil((c.until-Date.now())/1000);$('#commitmentGame').textContent=c.name;$('#commitmentTime').textContent=`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`}
  if(!!c!==!!tickClock.was){tickClock.was=!!c;bus.dispatchEvent(new Event('range'))}
  $('#sessionBanner').hidden=!a;if(a){$('#sessionGame').textContent=a.name;$('#sessionTime').textContent=core.minutesText((Date.now()-a.start)/60000)}
}
setInterval(tickClock,1000);bus.addEventListener('state',tickClock);
$('#sessionStop').onclick=()=>{
  const a=core.activeSession();if(a&&Date.now()-a.start>core.FORGOTTEN&&!confirm(`This clock has been running for ${core.minutesText((Date.now()-a.start)/60000)}. Log all of it?`)){core.dropSession();tickClock();toast('Clock stopped, nothing logged');return}
  const m=core.stopSession();tickClock();if(m)toast(`Logged ${core.minutesText(m)}`);if(page==='log')app.again()};
bus.addEventListener('closed',()=>{if(page==='log'||page==='library')app.again()});

document.addEventListener('keydown',e=>{
  if(document.querySelector('dialog[open]')||e.target.closest('input,select,textarea')||e.ctrlKey||e.metaKey||e.altKey)return;
  if(e.key==='/'&&page==='home'){e.preventDefault();$('#ask').focus();return}
  if((e.key===' '||e.key==='Enter')&&e.target.closest('button,a,summary'))return;
  if(app.key?.(e.key))e.preventDefault();
});

/* ---------- Start ---------- */
function importLink(){
  const link=location.hash.slice(6);history.replaceState(null,'',location.pathname);
  try{const data=JSON.parse(decodeURIComponent(escape(atob(link))));if(confirm('Replace what this browser remembers with the profile in this link?')){views.importProfile(data);return}}
  catch{setTimeout(()=>toast('That sync link is damaged'),0)}
  route();
}
refresh();tickClock();
// An app left open since yesterday starts the evening fresh, the same as a new visit.
let seen=Date.now();document.addEventListener('visibilitychange',()=>{if(document.hidden){seen=Date.now();return}if(Date.now()-seen>12*3600000){Object.assign(core.tonight,core.loadTonight());clearAsk();refresh();if(!$('dialog[open]'))app.again()}});
if(location.hash.startsWith('#sync='))importLink();
else{
  // Home-screen shortcuts open ./?go=pick, ./?go=wheel or ./?go=daily (spin and dashboard are the older names).
  const want=new URLSearchParams(location.search).get('go'),to={spin:'play/wheel',wheel:'play/wheel',daily:'log',dashboard:'log',library:'library',pick:'home'}[want];
  if(want)history.replaceState(null,'',location.pathname+(to?'#'+to:''));route();if(want==='pick')setTimeout(()=>$('#justPick')?.click(),500);
}
addEventListener('beforeinstallprompt',e=>{e.preventDefault();app.install=e});
navigator.serviceWorker?.register('./sw.js').catch(()=>{});
