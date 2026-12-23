// "Tonight": the sentence that narrows the library down. One copy of it moves between the front page and the filter sheet.
import * as core from './core.js';
import {TIERS,DEFAULTS,tonight,db} from './core.js';
import {parse,termLabel} from './ask.js';
import {$,$$,esc,plural,toast,icon,calm} from './ui.js';

export const bus=new EventTarget();
const BLANKS={
  time:['Time to play',{any:'any amount of time',30:'half an hour',60:'an hour',180:'two or three hours',night:'all night'}],
  mood:['Mood',{any:'anything',chill:'something chill',story:'a good story',explore:'exploring',strategy:'strategy',souls:'souls pain',sweat:'something sweaty',brainoff:'something brainless',sandbox:'a sandbox',medieval:'something medieval',horror:'horror'}],
  energy:['Energy',{normal:'fine',dead:'exhausted',locked:'wide awake'}],
  company:['Company',{any:'alone or not',solo:'alone',friends:'with friends'}],
  device:['Device',{any:'whatever is closest',handheld:'a handheld',controller:'a controller',kbm:'keyboard and mouse'}],
  play:['Played so far',{under2:'I’ve barely touched',unplayed:'I’ve never launched',under5:'under 5 hours in',under10:'under 10 hours in',all:'of any playtime'}],
  length:['Total length',{any:'any length of time',evening:'one evening at most',weekend:'a weekend at most',weeks:'a few weeks at most',long:'25 hours or more'}],
  rating:['Lowest player rating',{0:'any score',60:'60% or more',70:'70% or more',75:'75% or more',80:'80% or more',85:'85% or more',90:'90% or more',95:'95% or more'}],
  critics:['Lowest critics’ score',{0:'any score',70:'70 or more',80:'80 or more',85:'85 or more',90:'90 or more'}]
};
const SENTENCE=['I have ','time',' and want ','mood','. I’m ','energy',' and playing ','company',', on ','device','. Show me games ','play',' that take ','length',', with ','rating',' from players and ','critics',' from critics.'];
const FINE={
  risk:['Risk',{safe:'Safe pick',balanced:'Balanced',wildcard:'Wildcard',chaos:'Chaos (ignores most filters)'}],
  special:['Only',{none:'No special rule',archaeology:'Long-forgotten games',hidden:'Hidden gems',finish:'Games I started'}],
  tier:['Tier',{all:'All tiers',...TIERS}],
  size:['Games on the wheel and chart',{12:'12 games',20:'20 games',30:'30 games',50:'50 games',100:'100 games',all:'Everything in range'}],
  recent:['Leave out recent picks',{0:'No',10:'Last 10',20:'Last 20'}],
  cooldown:['“Not today” lasts',{1:'1 day',7:'1 week',30:'1 month'}]
};
const SWITCHES={weighted:'Let history, ratings and critics shift the odds',favs:'Favorites only',pins:'Pinned only',noReroll:'Hold me to the pick for 30 minutes'};
const RULE_NAMES={time:'the time limit',length:'the total length',mood:'the mood',energy:'“exhausted”',company:'the company',play:'the playtime limit',rating:'the player rating',critics:'the critics’ score',risk:'“safe pick”',special:'the special rule',tier:'the tier',favs:'“favorites only”',pins:'“pinned only”',recent:'the recent-pick rule',ship:'at-sea mode',event:'the surprise rule'};
const select=(key,options,label='')=>`<select data-key="${key}" id="f-${key}" ${label&&`aria-label="${label}"`}>${Object.entries(options).map(([v,t])=>`<option value="${v}">${esc(t)}</option>`).join('')}</select>`;

export const node=document.createElement('section');node.className='plan';node.setAttribute('aria-label','What do you feel like?');
node.innerHTML=`
  <form class="ask" id="askForm"><label class="visually-hidden" for="ask">Say what you feel like playing</label><input id="ask" type="text" autocomplete="off" enterkeyhint="search" placeholder="Say it: short co-op horror, never played"><button class="btn" type="submit">Find</button></form>
  <p class="ask-note" id="askNote" role="status" hidden></p>
  <p class="sentence" id="sentence">${SENTENCE.map((part,i)=>{
    if(!BLANKS[part])return SENTENCE[i-1] in BLANKS?part.replace(/^[.,]+/,''):part;
    return `<span class="keep"><span class="blank" data-blank="${part}"><span class="blank-text"></span>${select(part,BLANKS[part][1],BLANKS[part][0])}</span>${(SENTENCE[i+1]||'').match(/^[.,]*/)[0]}</span>`}).join('')}</p>
  <div class="terms" id="terms" hidden></div><div class="notice" id="weather" hidden></div>
  <p class="range" id="range" aria-live="polite"></p><div class="ways" id="ways" hidden></div>
  <details class="fine" id="fineTune"><summary>Fine-tune <span id="fineTuneNote"></span></summary><div class="fields">${Object.entries(FINE).map(([k,[label,o]])=>`<label class="field"><span>${label}</span>${select(k,o)}</label>`).join('')}<div class="switches">${Object.entries(SWITCHES).map(([k,t])=>`<label class="switch"><input type="checkbox" data-switch="${k}"><span>${t}</span></label>`).join('')}</div><button class="btn small" type="button" id="resetAll">Reset everything</button></div></details>`;
const at=s=>$(s,node);

let shown={};
function render(){
  for(const [k,[,options]] of Object.entries(BLANKS)){
    const blank=at(`[data-blank="${k}"]`),text=options[tonight[k]]??options[DEFAULTS[k]],span=$('.blank-text',blank);span.textContent=text;$('select',blank).value=tonight[k];blank.classList.toggle('set',tonight[k]!==DEFAULTS[k]);
    if(shown[k]&&shown[k]!==text&&!calm())span.animate([{backgroundColor:'var(--flash)'},{backgroundColor:'transparent'}],{duration:900,easing:'ease-out'});shown[k]=text;
  }
  for(const o of $$('#f-mood option',node))if(o.value!=='any')o.textContent=`${BLANKS.mood[1][o.value]} (${core.pool({...tonight,mood:o.value}).length})`;
  let changed=0;for(const k of Object.keys(FINE)){at('#f-'+k).value=tonight[k];if(tonight[k]!==DEFAULTS[k])changed++}
  for(const i of $$('[data-switch]',node)){i.checked=tonight[i.dataset.switch];if(i.checked!==DEFAULTS[i.dataset.switch])changed++}
  at('#fineTuneNote').textContent=changed?`${changed} changed`:'risk, tier, odds';
  at('#terms').hidden=!tonight.terms.length;at('#terms').innerHTML=tonight.terms.length?'<span>Also:</span>'+tonight.terms.map((t,i)=>`<button type="button" class="chip on" data-term="${i}" aria-label="Remove ${esc(termLabel(t))}">${esc(termLabel(t))} ${icon('close')}</button>`).join(''):'';
  const ev=db.settings.randomEvent,w=ev&&core.WEATHER[ev.type];at('#weather').hidden=!w;if(w)at('#weather').innerHTML=`<span><b>${w[0]}!</b> For the next ${+ev.remaining>1?+ev.remaining+' picks':'pick'}, ${w[1]}.</span><button class="btn small" type="button" data-relax="event">Ignore it</button>`;
  const n=range.length,blind=(k,off,test)=>tonight[k]!==off&&tonight.risk!=='chaos'?core.pool({...tonight,[k]:off}).filter(test).length:0,noScore=blind('critics','0',g=>core.criticScore(g)==null),noLength=tonight.length==='long'?0:blind('length','any',g=>!core.lengthOf(g)?.sure&&!core.noEnd(g));
  at('#range').innerHTML=n?`<b>${plural(n,'game')}</b> to choose from.${noScore?` ${noScore} more would fit but ${noScore===1?'has':'have'} no critics’ score.`:''}${noLength?` ${noLength} more might, but how long ${noLength===1?'it takes':'they take'} isn’t known well enough.`:''}`:'<b>Nothing fits all of that.</b> Easing one of these would help:';
  const ways=at('#ways');ways.hidden=!!n;if(n)return;const list=core.relaxations().slice(0,4);
  ways.innerHTML=list.length?list.map(([k,c])=>`<button type="button" class="btn small" data-relax="${k}">Drop ${k.startsWith('term:')?'“'+esc(termLabel(tonight.terms[+k.slice(5)]))+'”':RULE_NAMES[k]||k} <small>${plural(c,'game')}</small></button>`).join(''):'<button type="button" class="btn small" data-relax="all">Reset everything</button>';
}
export const clearAsk=()=>{at('#ask').value='';at('#askNote').hidden=true};
export let range=core.pool();
export function refresh(){core.saveTonight();range=core.pool();render();bus.dispatchEvent(new Event('range'))}

node.addEventListener('change',e=>{const k=e.target.dataset.key,s=e.target.dataset.switch;if(k){tonight[k]=e.target.value;if(tonight.typed)delete tonight.typed[k]}else if(s)tonight[s]=e.target.checked;else return;at('#askNote').hidden=true;refresh()});
node.addEventListener('click',e=>{
  const t=e.target.closest('[data-term]'),r=e.target.closest('[data-relax]');
  if(t){tonight.terms.splice(+t.dataset.term,1);refresh();($('[data-term]',node)||at('#ask')).focus({preventScroll:true})}
  if(r){r.dataset.relax==='all'?core.resetTonight():core.relax(r.dataset.relax);refresh()}
});
at('#resetAll').onclick=()=>{const d=tonight.deck;core.resetTonight();tonight.deck=d;at('#ask').value='';at('#askNote').hidden=true;refresh();toast('Everything is back to normal')};
at('#askForm').addEventListener('submit',e=>{
  e.preventDefault();const text=at('#ask').value.trim();if(!text)return;at('#ask').blur();const r=parse(text),said=Object.keys(r.set).length+r.terms.length;
  if(said){
    // Settings that outlast the evening go back to what they were before the previous request.
    Object.assign(tonight,tonight.typed||{},{typed:null});if(r.terms.some(t=>t.type==='like'&&!t.not)&&!r.set.play)r.set.play='under10';
    const before={};for(const k of ['play','rating','critics','device'])if(k in r.set)before[k]=tonight[k];if(Object.keys(before).length)tonight.typed=before;
    Object.assign(tonight,{time:'any',length:'any',mood:'any',energy:'normal',company:'any',risk:'balanced',special:'none',favs:false,pins:false},r.set);tonight.terms=r.terms}
  refresh();const n=at('#askNote');n.textContent=!said?'None of that matches a mood, a Steam tag or a game you own. Try words like “cozy”, “pirates”, “an hour” or “like Terraria”.':r.unknown.length?`Left out ${r.unknown.map(u=>`“${u}”`).join(', ')}: no mood or Steam tag by that name.`:'';n.hidden=!n.textContent;
});
at('#fineTune').open=core.load('sbpFineTune',false);at('#fineTune').addEventListener('toggle',e=>core.save('sbpFineTune',e.target.open));

/* The same thing in one line, for the bar above each toy. */
export function summary(){
  const parts=[];for(const k of ['time','length','mood','energy','company','device'])if(tonight[k]!==DEFAULTS[k])parts.push(BLANKS[k][1][tonight[k]]);
  if(tonight.critics!=='0')parts.push(`critics ${tonight.critics}+`);if(tonight.rating!==DEFAULTS.rating)parts.push(`players ${tonight.rating}%+`);for(const t of tonight.terms)parts.push(termLabel(t));if(tonight.special!=='none')parts.push(FINE.special[1][tonight.special].toLowerCase());
  return parts.length?parts.join(', '):'anything goes';
}
render();
