// The page for one game. After a pick it opens as the big reveal; otherwise it is just a closer look.
import * as core from './core.js';
import {TIERS,MOODS,STATUSES,OUTLETS,db,tonight} from './core.js';
import {$,esc,plural,toast,art,cover,icon,stamp,confetti,calm,picture,drawCover,keepFocus} from './ui.js';
import {fanfare,bell} from './sfx.js';
import {refresh,bus} from './tonight.js';

const dialog=$('#game'),box=$('#gameBox');let current=null,again=null;
export const openCard=()=>current?.g||null;
export const setAgain=f=>{again=f};

/* A toy has chosen. */
export function win(g,{chance,from,quiet}={}){
  if(core.commitment()){toast(`You are committed to ${core.commitment().name} for now`);open(core.gameById(core.commitment().appid));return}
  core.recordPick(g);if(tonight.noReroll)core.commit(g);quiet?bell():fanfare();
  const w=core.weatherAfterPick();open(g,{pick:true,chance,from});confetti();if(w)toast(`${core.WEATHER[w][0]}: ${core.WEATHER[w][1]}`);refresh();bus.dispatchEvent(new Event('state'));
}
export function open(g,o={}){
  if(!g)return;current={g,...o};$('#gameStatus').textContent='';draw();if(!dialog.open)dialog.showModal();dialog.scrollTop=0;dialog.classList.toggle('reveal',!!o.pick&&!calm());$('#game .g-name').focus?.();
  if(!calm())countUp();more(g);
}
export function close(){if(dialog.open)dialog.close()}
dialog.addEventListener('close',()=>{current=null;bus.dispatchEvent(new Event('closed'))});
dialog.addEventListener('click',e=>{if(e.target===dialog)close()});

function countUp(){const s=$('.g-critics .stamp.big',dialog);if(!s)return;const end=+$('b',s).textContent,t0=performance.now()+(current.pick?650:0);(function f(now){const t=Math.min(1,Math.max(0,(now-t0)/900)),v=Math.round(end*(1-(1-t)**3));$('b',s).textContent=v;s.style.setProperty('--p',v);if(t<1&&s.isConnected)requestAnimationFrame(f)})(performance.now())}
/* Description and screenshots arrive a moment later. */
async function more(g){
  const a=await core.aboutGame(g);if(current?.g!==g)return;const text=$('#gAbout',dialog);if(!text)return;
  text.innerHTML=(a.text?`<p>${esc(a.text)}</p>`:'')+(a.shots.length?`<div class="shots">${a.shots.map((s,i)=>`<a href="${a.big[i]}" target="_blank" rel="noopener" aria-label="Screenshot ${i+1}, full size">${art(s,'')}</a>`).join('')}</div>`:'');
  const h=$('.g-hero',dialog);if(h&&!core.hero(g)&&a.big[0])h.style.backgroundImage=`url("${a.big[0]}")`;
}
function critics(g){
  const c=core.criticsOf(g),n=c?.s?.length||0,avg=[c?.oc&&`OpenCritic ${c.oc}`,c?.mc&&`Metacritic ${c.mc}`,c?.rec&&`${c.rec}% of critics recommend it`].filter(Boolean);
  if(!c||(c.c==null&&!n&&!avg.length))return `<section class="g-critics none"><h3>Critics</h3><p>No reviews found for this game. ${g.rating==null?'Players have not rated it either.':`Players give it ${g.rating.toFixed(0)}% on SteamDB.`}</p></section>`;
  return `<section class="g-critics"><div class="g-verdict">${stamp(c.c,'big')}<div><h3>${c.c==null?'Critics':core.verdict(c)}</h3><p>${c.of?`The outlets below reviewed the original, ${esc(c.of.replace(/ \(.*\)$/,''))}`:n>=3?`Average of ${n} outlets, IGN not included`:avg.length?'From review aggregators':!n?'From review aggregators':n===1?'From a single review':'From two reviews, too few for a score'}${g.rating==null?'':`. Players: ${g.rating.toFixed(0)}%`}</p></div></div>
    ${n?`<ul class="outlets">${c.s.map(([o,text,v])=>`<li><span>${esc(OUTLETS[o])}</span><i><b style="width:${v}%"></b></i><strong>${esc(text)}</strong></li>`).join('')}</ul>`:''}
    <p class="src">${avg.join(' · ')}${avg.length?' · ':''}<a href="${c.w?`https://en.wikipedia.org/wiki/${encodeURIComponent(c.w.replace(/ /g,'_'))}#Reception`:`https://www.metacritic.com/search/${encodeURIComponent(g.name)}/`}" target="_blank" rel="noopener">Where these come from</a></p></section>`;
}
/* Bars on one scale: your hours against what the game takes. */
function howLong(g){
  const l=core.lengthOf(g),end=!core.noEnd(g),time=core.lengthText,url=l?.hltb?`https://howlongtobeat.com/game/${l.hltb}`:`https://howlongtobeat.com/?q=${encodeURIComponent(g.name.replace(/[™®©]/g,''))}`,link=end?` <a href="${url}" target="_blank" rel="noopener">${l?.hltb?'Its page on':'Look it up on'} HowLongToBeat</a>.`:'';
  const all=end&&l?.all||0;if(!l?.hours&&!all)return `<section class="g-length"><h3>How long?</h3><p>${end?'No playtime data for this one yet.':'It has no end.'}${link}</p></section>`;
  const rows=l.finish?[['Story',l.story],['With extras',l.normal],['Everything',l.all]].filter(r=>r[1]):[['Typical player',l.typical],['Everything',all]].filter(r=>r[1]),max=Math.max(g.hours,...rows.map(r=>r[1])),bar=(name,h,text,cls='')=>`<li class="${cls}"><span>${name}</span><i><b style="width:${Math.max(1,h/max*100)}%"></b></i><strong>${text}</strong></li>`;
  return `<section class="g-length"><h3>${!end?'No end in sight':!l.hours?`${time(all)} for everything`:l.finish?(l.story?`${time(l.hours)} to the credits`:`About ${time(l.hours)} for a normal playthrough`):l.sure?`About ${time(l.hours)}`:`${time(l.hours)} is typical`}</h3><ul class="outlets">${rows.map(([n,h])=>bar(n,h,time(h))).join('')}${bar('You',g.hours,g.hours?core.hoursText(g.hours):'0 h','mine')}</ul>
    <p class="src">${l.finish||!l.hours?'Times from IGDB’s players.':`${all?'Everything is from IGDB’s players. The typical player is what':'What'} the median owner has on the clock (SteamSpy)${!end?'.':l.sure?', which for a game like this is usually close to its length.':'. Many people leave games like this early, so it may well be longer.'}`}${link}</p></section>`;
}
const render=()=>keepFocus(box,draw);
function draw(){
  const {g,pick,chance,from}=current,i=core.info(g),fav=db.favs.has(g.appid),pin=db.pins.has(g.appid),odds=core.weigh(g),same=core.similarTo(g,6),locked=core.commitment(),h=core.hero(g)||core.header(g);
  const len=core.lengthOf(g),facts=[g.hours?`${core.hoursText(g.hours)} played`:'Never launched',core.noEnd(g)?'No end':len?.hours?len.sure?`About ${core.lengthText(len.hours)} long`:`Typical player: ${core.lengthText(len.hours)}`:'',`Plays in ${core.SESSION_TEXT[i.session]}`,g.price==null?'':g.price===0?'Free to play':`$${g.price.toFixed(2)} at full price`].filter(Boolean);
  box.innerHTML=`<div class="g">
    <div class="g-hero" style="background-image:url('${h}')"></div><button class="btn icon g-close" type="button" data-act="close" aria-label="Close">${icon('close')}</button>
    <header class="g-head">${cover(g,'g-cover',true)}<div><p class="kicker">${pick?`Tonight you play${chance&&from>1?` <small>it had a ${chance>.5?Math.round(chance*100)+'%':'1 in '+Math.round(1/chance)} chance</small>`:''}`:'A closer look'}</p><h2 class="g-name${g.name.length>30?' long':''}" tabindex="-1">${esc(g.name)}</h2><p class="facts">${facts.map(f=>`<span>${f}</span>`).join('')}</p></div></header>
    <div class="g-main">${pick?`<button class="sail" type="button" data-act="launch">Launch in Steam</button><button class="btn" type="button" data-act="no" ${locked?'disabled':''} title="Counts as turning it down">Not this one</button>`:`<button class="sail" type="button" data-act="tonight" ${locked?'disabled':''}>Play this tonight</button><button class="btn" type="button" data-act="launch">Launch</button>`}</div>
    <div class="g-body"><div class="g-left">
      <p class="why">${core.reasons(g).map(esc).join(' ')}</p>
      <div class="g-tools"><button class="btn quiet" type="button" data-act="fav" aria-pressed="${fav}">${icon('fav')}${fav?'Favorite':'Favorite it'}</button><button class="btn quiet" type="button" data-act="pin" aria-pressed="${pin}">${icon('pin')}${pin?'Pinned':'Pin it'}</button><button class="btn quiet" type="button" data-act="store">${icon('store')}Store page</button><button class="btn quiet" type="button" data-act="share">${icon('share')}Share</button></div>
      <div id="gAbout" class="g-about"></div>
      <div class="after"><h3>How did it go?</h3><div class="row"><button class="chip" type="button" data-act="play">Playing it now</button><button class="chip" type="button" data-act="love">Loved it</button><button class="chip" type="button" data-act="skip">Not for me</button><button class="chip" type="button" data-act="notToday">Not today</button></div><label class="inline-field"><span>Status</span><select id="statusSelect">${Object.entries(STATUSES).map(([k,v])=>`<option value="${k}" ${core.statusOf(g)===k?'selected':''}>${v}</option>`).join('')}</select></label></div>
    </div><div class="g-right">${critics(g)}${howLong(g)}
      <details class="odds"><summary>What went into its odds</summary><table>${odds.rows.map(([n,v])=>`<tr><td>${esc(n)}</td><td>${v>0?'+':'−'}${Math.abs(v).toFixed(0)}</td></tr>`).join('')}<tr class="sum"><td>Its weight in the draw</td><td>${odds.total.toFixed(0)}</td></tr></table><p class="muted">${TIERS[g.tier]}. ${[...i.moods].filter(m=>MOODS[m]).map(m=>MOODS[m]).join(', ')||'No mood'}. Steam tags: ${esc(core.tagsOf(g).slice(0,8).join(', ')||(g.tags||[]).join(', ')||'none')}.</p></details></div></div>
    ${same.length?`<section class="same"><h3>More like this in your library</h3><div class="rail">${same.map(x=>`<button type="button" class="pick-card" data-open="${x.appid}">${cover(x)}${stamp(core.criticScore(x))}<b>${esc(x.name)}</b></button>`).join('')}</div></section>`:''}</div>`;
}
function after(text){toast(text);render();more(current.g);refresh();bus.dispatchEvent(new Event('state'))}
dialog.addEventListener('click',e=>{
  const o=e.target.closest('[data-open]');if(o){open(core.gameById(o.dataset.open));return}
  const act=e.target.closest('[data-act]')?.dataset.act;if(!act||!current)return;const g=current.g;
  if(act==='close')close();
  else if(act==='launch')launch(g);
  else if(act==='store')window.open(`https://store.steampowered.com/app/${g.appid}/`,'_blank','noopener');
  else if(act==='share')share(g);
  else if(act==='fav'||act==='pin'){core.toggle(act==='fav'?'favs':'pins',g);render();more(g);refresh()}
  else if(act==='tonight')win(g,{quiet:true});
  else if(act==='no'){core.dodge(g);if(db.dodges[g.appid]===5)toast(`Five times now. ${g.name} goes to Game Jail.`);const f=again;close();refresh();f?.()}
  else if(act==='play'){core.giveFeedback(g,'play');const old=core.startSession(g);after(old?`${old.minutes?`Logged ${core.minutesText(old.minutes)} of ${old.name}`:`The clock for ${old.name} was left on for days, so it was not logged`}. It now runs for ${g.name}`:`The clock is running for ${g.name}`)}
  else if(act==='love'){core.giveFeedback(g,'love');after('Marked finished. More like it will come up')}
  else if(act==='skip'){core.giveFeedback(g,'skip');after('Dropped. You can give it a second chance from the log')}
  else if(act==='notToday'){core.giveFeedback(g,'notToday');after(`Out of the draw for ${plural(+tonight.cooldown,'day')}`)}
});
dialog.addEventListener('change',e=>{if(e.target.id==='statusSelect'&&current){core.setStatus(current.g,e.target.value);after(`Marked ${STATUSES[e.target.value].toLowerCase()}`)}});
export function launch(g){location.href=`steam://run/${g.appid}`}

/* ---------- Share picture ---------- */
async function share(g){
  const c=document.createElement('canvas');c.width=1200;c.height=630;const x=c.getContext('2d'),a=await core.aboutGame(g);
  const back=await picture(core.hero(g),a.big[0],core.header(g)),front=await picture(core.poster(g),core.header(g),core.capsule(g));
  x.fillStyle='#0d1b24';x.fillRect(0,0,1200,630);if(back)drawCover(x,back,0,0,1200,630);const s=x.createLinearGradient(0,0,0,630);s.addColorStop(0,'rgba(10,20,28,.25)');s.addColorStop(1,'rgba(10,20,28,.94)');x.fillStyle=s;x.fillRect(0,0,1200,630);
  if(front){x.save();x.shadowColor='rgba(0,0,0,.6)';x.shadowBlur=40;x.translate(210,320);x.rotate(-.04);x.fillStyle='#000';x.fillRect(-140,-210,280,420);x.shadowBlur=0;drawCover(x,front,-140,-210,280,420);x.restore()}
  x.fillStyle='#fff';x.font='600 30px Commissioner,sans-serif';x.fillText('Tonight I play',400,330);let size=92;const words=g.name.split(' '),wrap=()=>{x.font=`900 ${size}px "Commissioner Flair",sans-serif`;const out=[''];for(const w of words){const t=(out.at(-1)+' '+w).trim();if(x.measureText(t).width>730&&out.at(-1))out.push(w);else out[out.length-1]=t}return out};let lines=wrap();while((lines.length>2||lines.some(l=>x.measureText(l).width>730))&&size>30){size-=4;lines=wrap()}
  lines.forEach((l,i)=>x.fillText(l,400,330+size*1.02*(i+1)));const cs=core.criticScore(g);x.font='500 27px Commissioner,sans-serif';x.fillStyle='#d5e3ea';x.fillText([cs!=null&&`Critics ${cs}`,g.rating!=null&&`Players ${g.rating.toFixed(0)}%`,core.hoursText(g.hours)].filter(Boolean).join('   '),400,Math.min(600,330+size*1.02*lines.length+52));
  c.toBlob(async blob=>{if(!blob)return;const file=new File([blob],`tonight-${g.appid}.png`,{type:'image/png'});if(navigator.canShare?.({files:[file]})){try{await navigator.share({files:[file],title:`Tonight: ${g.name}`});return}catch(err){if(err.name==='AbortError')return}}const d=document.createElement('a');d.href=URL.createObjectURL(blob);d.download=file.name;d.click();setTimeout(()=>URL.revokeObjectURL(d.href),1000);toast('Picture saved')},'image/png');
}
