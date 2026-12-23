// The library list, the log and settings.
import * as core from './core.js';
import {GAMES,STATS,TIERS,MOODS,db,tonight} from './core.js';
import {$,$$,esc,plural,when,toast,art,stampOf,icon,keepFocus} from './ui.js';
import {sound,haptics,setSound,setHaptics} from './sfx.js';

const row=(g,extra='',action='')=>`<div class="item"><button type="button" class="item-open" data-open="${g.appid}">${art(core.capsule(g),'')}<span><b>${esc(g.name)}</b><small>${extra||core.hoursText(g.hours)}</small></span></button>${action}</div>`;


/* ---------- Library ---------- */
const longDate=d=>new Date((d||core.dayKey())+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'});
const len=g=>core.noEnd(g)?'–':core.lengthOf(g)?.hours?core.lengthText(core.lengthOf(g).hours):'–';
const rough=g=>{const l=core.lengthOf(g);return core.noEnd(g)||!l?.hours?1e9:l.sure||1e6+l.hours}; // unsure lengths go after the sure ones
const PAGE=80,list={tab:'must',sort:'odds',search:'',mode:'all',limit:PAGE};
const TABS=[['must','Must play'],['taste','Your taste'],['try','Try it'],['skip','Probably skip'],['played','Played enough'],['coop','Co-op'],['all','All']];
const COOP=[['all','All co-op',()=>true],['o','Online',g=>(g.cm||'').includes('o')],['l','Couch',g=>(g.cm||'').includes('l')]];
const inTab=(g,t)=>t==='all'||(t==='coop'?g.coop&&COOP.find(m=>m[0]===list.mode)[2](g):g.tier===t);
function library(el,app){
  el.innerHTML=`<header class="view-head"><h2>Library</h2><p>All ${GAMES.length} games. Odds are the weight each one gets under tonight’s settings.</p></header>
    <div class="list-tools"><input id="search" type="search" placeholder="Search ${GAMES.length} games" aria-label="Search the library" value="${esc(list.search)}"><label class="inline-field"><span>Sort by</span><select id="sort"><option value="odds">Best odds</option><option value="critics">Critics</option><option value="rating">Players</option><option value="length">Shortest first</option><option value="hours">Hours played</option><option value="name">Name</option></select></label></div>
    <div class="chips" id="tabs" role="group" aria-label="Lists"></div><div class="chips sub" id="modes" role="group" aria-label="Co-op mode" hidden></div>
    <div class="list-bar"><span id="count"></span><button class="btn" type="button" id="pickList"></button></div>
    <div class="table" id="rows"></div><section class="block" id="collections"></section>`;collections($('#collections',el),app);
  $('#sort',el).value=list.sort;let shown=[];
  const draw=()=>keepFocus(el,redraw),redraw=()=>{
    const term=list.search.trim().toLowerCase(),w=new Map(),match=g=>!term||g.name.toLowerCase().includes(term)||(term.length>2&&core.tagsOf(g).some(t=>t.toLowerCase().startsWith(term)));
    $('#tabs',el).innerHTML=TABS.map(([k,t])=>{const n=GAMES.filter(g=>(k==='coop'?g.coop:inTab(g,k))&&match(g)).length;return `<button type="button" class="chip${list.tab===k?' on':''}" aria-pressed="${list.tab===k}" data-tab="${k}">${t} <small>${n}</small></button>`}).join('');
    const modes=$('#modes',el);modes.hidden=list.tab!=='coop';if(!modes.hidden)modes.innerHTML=COOP.map(([k,t,f])=>`<button type="button" class="chip${list.mode===k?' on':''}" aria-pressed="${list.mode===k}" data-mode="${k}">${t} <small>${GAMES.filter(g=>g.coop&&f(g)&&match(g)).length}</small></button>`).join('');
    shown=GAMES.filter(g=>inTab(g,list.tab)&&match(g));for(const g of shown)w.set(g.appid,core.weight(g));
    shown.sort({odds:(a,b)=>w.get(b.appid)-w.get(a.appid)||(b.rating||0)-(a.rating||0),critics:(a,b)=>(core.criticScore(b)??-1)-(core.criticScore(a)??-1)||(b.rating||0)-(a.rating||0),length:(a,b)=>rough(a)-rough(b)||a.name.localeCompare(b.name),rating:(a,b)=>(b.rating??-1)-(a.rating??-1),hours:(a,b)=>b.hours-a.hours||a.name.localeCompare(b.name),name:(a,b)=>a.name.localeCompare(b.name)}[list.sort]);
    const can=shown.filter(g=>g.wheelEligible&&!core.isCooling(g));$('#count',el).textContent=plural(shown.length,'game');const b=$('#pickList',el);b.disabled=!can.length;b.textContent='Pick one of these for me';b.onclick=()=>{const c=core.choose(can);app.win(c.game,{chance:c.chance,from:can.length})};
    $('#rows',el).innerHTML=shown.length?`<div class="tr th" aria-hidden="true"><span></span><span>Game</span><span>Played</span><span>Typical</span><span>Critics</span><span>Players</span><span>Odds</span><span></span></div>`+shown.slice(0,list.limit).map((g,i,rows)=>{
      const known=x=>!!core.lengthOf(x)?.sure,rest=list.sort==='length'&&i&&known(rows[i-1])&&!known(g)?'<p class="tr-rest">Length not known well enough. By what the typical player has on the clock:</p>':'';
      const pin=db.pins.has(g.appid),fav=db.favs.has(g.appid),st=core.statusOf(g),notes=[TIERS[g.tier],...(st==='unplayed'||st==='tried'?[]:[core.STATUSES[st]]),...(core.isJailed(g)?['In Game Jail']:[]),...(core.isCooling(g)?['Not today']:[]),...(list.tab==='coop'?[['o','Online'],['l','Couch'],['n','LAN']].filter(([k])=>(g.cm||'').includes(k)).map(x=>x[1]):(g.tags||[]).slice(0,2))];
      return `${rest}<div class="tr">${art(core.capsule(g),'','cap')}<div class="tr-main"><button type="button" class="tr-name" data-open="${g.appid}">${esc(g.name)}</button><small>${notes.map(esc).join(', ')}${len(g)==='–'?'':`<span class="slim">, ${core.lengthOf(g).sure?'about':'typically played'} ${len(g)}</span>`}</small></div><span class="n">${g.hours?core.hoursText(g.hours):'–'}</span><span class="n">${len(g)}</span><span class="n c">${core.criticScore(g)==null?'–':stampOf(g,'small')}</span><span class="n">${g.rating==null?'–':g.rating.toFixed(0)+'%'}</span><span class="n">${g.wheelEligible?w.get(g.appid).toFixed(0):'–'}</span><span class="tr-act"><button type="button" class="mark" data-mark="pins" data-id="${g.appid}" aria-pressed="${pin}" aria-label="Pin ${esc(g.name)}">${icon('pin')}</button><button type="button" class="mark" data-mark="favs" data-id="${g.appid}" aria-pressed="${fav}" aria-label="Favorite ${esc(g.name)}">${icon('fav')}</button></span></div>`}).join('')
      +(shown.length>list.limit?`<button class="btn more" type="button" data-more>Show ${Math.min(PAGE,shown.length-list.limit)} more of ${shown.length-list.limit}</button>`:''):`<p class="empty">No game here matches “${esc(list.search)}”. Clear the search or try the All list.</p>`;
  };
  $('#search',el).oninput=e=>{list.search=e.target.value;list.limit=PAGE;draw()};$('#sort',el).onchange=e=>{list.sort=e.target.value;list.limit=PAGE;draw()};
  $('#tabs',el).onclick=e=>{const b=e.target.closest('[data-tab]');if(b){list.tab=b.dataset.tab;list.limit=PAGE;draw()}};$('#modes',el).onclick=e=>{const b=e.target.closest('[data-mode]');if(b){list.mode=b.dataset.mode;list.limit=PAGE;draw()}};
  $('#rows',el).onclick=e=>{
    const o=e.target.closest('[data-open]'),m=e.target.closest('[data-mark]');if(o)return app.open(core.gameById(o.dataset.open));
    if(m){m.setAttribute('aria-pressed',core.toggle(m.dataset.mark,core.gameById(m.dataset.id)));app.refresh();return}
    if(e.target.closest('[data-more]')){list.limit+=PAGE;draw()}
  };
  draw();
}

/* ---------- Log ---------- */
/* What the unopened pile adds up to, and when it would be done. */
function pace(never){
  const timed=never.filter(g=>g.wheelEligible&&core.statusOf(g)==='unplayed'&&!core.noEnd(g)&&core.lengthOf(g)?.hours),sum=timed.reduce((a,g)=>a+core.lengthOf(g).hours,0),years=core.accountYears(),week=years?STATS.hours/(years*52.2):0;if(!timed.length||!week)return '';
  const quick=timed.filter(g=>(g.rating||0)>=80&&core.lengthOf(g).sure).sort((a,b)=>core.lengthOf(a).sure-core.lengthOf(b).sure)[0],end=new Date(Date.now()+sum/week*7*core.DAY).getFullYear(),done=timed.filter(g=>core.lengthOf(g).finish).length,each=!done?'as long as the typical player does':done===timed.length?'the hours it takes to finish':'the hours it takes to finish, or the typical playtime where nobody timed that';
  return `<section class="block"><h3>At this pace</h3><p><b class="big">${end}</b> is when you would be through ${timed.length} of your unopened games if you gave each ${each}. That is ${Math.round(sum).toLocaleString('en')} hours, and your lifetime average is ${week.toFixed(1)} a week.</p>${quick?`<p>Quickest win: <button type="button" class="link" data-open="${quick.appid}">${esc(quick.name)}</button>, about ${core.lengthText(core.lengthOf(quick).hours)}.</p>`:''}</section>`;
}
const bar=(label,value,max,text)=>`<div class="meter"><span>${esc(label)}</span><i><b style="width:${max?Math.max(1.5,value/max*100):0}%"></b></i><em>${text}</em></div>`;
function log(el,app){
  const k=core.dayKey(),day=core.dailyGame(k),done=db.daily[k]?.completed;if(!db.daily[k]){db.daily[k]={appid:day.appid};core.save('gpDaily',db.daily)}
  const streak=core.dailyStreak(),week=db.sessions.filter(s=>s.end>=Date.now()-7*core.DAY),sumOf=a=>a.reduce((t,s)=>t+s.minutes,0),counts=core.statusCounts();
  const never=GAMES.filter(g=>g.hours===0),value=never.reduce((a,g)=>a+(g.price||0),0),most=[...GAMES].sort((a,b)=>b.hours-a.hours).slice(0,8),tagN={};never.forEach(g=>(g.tags||[]).forEach(t=>tagN[t]=(tagN[t]||0)+1));
  const top=Object.entries(tagN).sort((a,b)=>b[1]-a[1]).slice(0,8),taste=core.tasteScores().filter(t=>t[1]>0),jail=GAMES.filter(core.isJailed).sort((a,b)=>db.dodges[b.appid]-db.dodges[a.appid]),wrecks=core.wrecks(),stones=core.milestones();
  const days={};db.sessions.forEach(s=>{const d=core.dayKey(new Date(s.start));days[d]=(days[d]||0)+s.minutes});const cells=[],d0=new Date();d0.setDate(d0.getDate()-83);for(let i=0;i<84;i++){const key=core.dayKey(d0),v=days[key]||0;cells.push(`<i data-l="${v>=180?4:v>=90?3:v>=30?2:v>0?1:0}" title="${key}: ${core.minutesText(v)}"></i>`);d0.setDate(d0.getDate()+1)}
  el.innerHTML=`<header class="view-head"><h2>Log</h2><p>What you have played, what you keep avoiding, and one game a day to chip away at the pile.</p></header>
  <section class="block daily"><div>${art(core.header(day),core.capsule(day),'daily-art')}</div><div><p class="kicker">Today’s game${streak?`, day ${streak+(done?0:1)} in a row`:''}</p><h3>${esc(day.name)}</h3><p>${done?'Done for today. A new one comes up at midnight.':`Give it 45 minutes. ${esc(core.reasons(day)[0])}`}</p><div class="row">${done?'':'<button class="sail small" type="button" id="dailyGo">Start the clock and launch</button><button class="btn" type="button" id="dailyDone">Mark it done</button>'}<button class="btn" type="button" data-open="${day.appid}">Read about it</button></div></div></section>
  <div class="two">
    <section class="block"><h3>The backlog</h3>${bar('Launched',GAMES.length-counts.unplayed,GAMES.length,`${GAMES.length-counts.unplayed}`)}${bar('Never launched',counts.unplayed,GAMES.length,`${counts.unplayed}`)}${bar('Playing',counts.playing,GAMES.length,`${counts.playing}`)}${bar('Finished',counts.finished,GAMES.length,`${counts.finished}`)}${bar('Dropped',counts.dropped,GAMES.length,`${counts.dropped}`)}
      <p>${Math.round(STATS.hours).toLocaleString('en')} hours played in all.${value?` The games you never launched would cost about $${Math.round(value).toLocaleString('en')} at full price.`:''}${top.length?` They are mostly ${top.slice(0,4).map(t=>esc(t[0])).join(', ')}.`:''}</p></section>
    ${pace(never)}
    <section class="block"><h3>Most played</h3>${most.map(g=>bar(g.name,g.hours,most[0].hours,`${Math.round(g.hours)} h`)).join('')}</section>
    <section class="block"><h3>What you gravitate to</h3>${taste.map(([m,v])=>bar(MOODS[m],v,taste[0][1],`${Math.round(v/taste[0][1]*100)}%`)).join('')}<p>From playtime, plus what you loved, favorited and pinned here.</p></section>
    <section class="block"><h3>Time on the clock</h3><p><b class="big">${core.minutesText(sumOf(week))}</b> in the last 7 days, over ${plural(week.length,'session')}. ${core.minutesText(sumOf(db.sessions))} tracked in total.</p><div class="heat" role="img" aria-label="Play time on each of the last 84 days">${cells.join('')}</div>${db.sessions.slice(0,6).map(s=>`<div class="line"><span>${esc(s.name)}</span><small>${when(s.start)}, ${core.minutesText(s.minutes)}</small></div>`).join('')||'<p class="empty">No sessions yet. Press “Playing it now” on a game and the clock starts.</p>'}</section>
    <section class="block"><h3>Recent picks</h3>${db.history.slice(0,10).map(h=>`<div class="line">${core.gameById(h.appid)?`<button type="button" class="link" data-open="${h.appid}">${esc(h.name)}</button>`:`<span>${esc(h.name)}</span>`}<small>${when(h.at)}</small></div>`).join('')||'<p class="empty">No picks yet. Go and make one.</p>'}${db.history.length?'<button class="btn small" type="button" id="clearHistory">Clear all picks</button>':''}</section>
    <section class="block"><h3>Game Jail</h3><p>Turn a game down five times and it is locked up here, with better odds from then on. Play it and it walks free.</p>${jail.map(g=>row(g,`Turned down ${plural(db.dodges[g.appid],'time')}`,`<button class="btn small" type="button" data-face="${g.appid}">Face it</button>`)).join('')||'<p class="empty">Nobody is locked up.</p>'}</section>
    <section class="block"><h3>Dropped</h3><p>Not for you, you said. People change.</p>${wrecks.slice(0,20).map(g=>row(g,'',`<button class="btn small" type="button" data-raise="${g.appid}">Second chance</button>`)).join('')||'<p class="empty">You have not dropped anything yet.</p>'}</section>
    <section class="block"><h3>Milestones</h3><ul class="stones">${stones.map(([n,on])=>`<li class="${on?'on':''}">${esc(n)}<span class="visually-hidden">${on?' reached':' not yet'}</span></li>`).join('')}</ul></section>
  </div>
  <section class="block"><h3>Bingo</h3><p>Tick a square when you have done it. ${plural(core.bingoLines(),'line')} complete.</p><div class="bingo">${core.BINGO.map((t,i)=>`<button type="button" data-bingo="${i}" aria-pressed="${i===12||!!db.bingo[i]}" ${i===12?'disabled':''}>${t}</button>`).join('')}</div><button class="btn small" type="button" id="bingoReset">Start a new card</button></section>`;
  const again=()=>app.again();
  $('#dailyGo',el)?.addEventListener('click',()=>{const old=core.startSession(day);if(old)toast(old.minutes?`Logged ${core.minutesText(old.minutes)} of ${old.name}`:`The clock for ${old.name} was left on for days, so it was not logged`);app.tickClock();app.launch(day);again()});$('#dailyDone',el)?.addEventListener('click',()=>{core.completeDaily();toast('Done for today');again()});
  $('#clearHistory',el)?.addEventListener('click',()=>{if(!confirm('Clear all your picks? This cannot be undone.'))return;db.history=[];core.save('sbpHistory',[]);app.refresh();again()});
  $('#bingoReset',el).onclick=()=>{if(confirm('Clear this bingo card?')){db.bingo={};core.save('gpBingo',{});again()}};
  el.onclick=e=>{const b=e.target.closest('[data-face],[data-raise],[data-bingo],[data-open]');if(!b)return;const {face,raise,bingo,open}=b.dataset;
    if(open)app.open(core.gameById(open));else if(face)app.win(core.gameById(face));
    else if(raise){core.raiseWreck(core.gameById(raise));toast(`${core.gameById(raise).name} is back in the draw`);app.refresh();again()}
    else if(bingo){db.bingo[bingo]=!db.bingo[bingo];core.save('gpBingo',db.bingo);again()}};
}

/* ---------- Collections: your own decks for any toy ---------- */
function collections(el,app){
  const names=Object.keys(db.collections);
  el.innerHTML=`<h3>Collections</h3><p>Your own decks. Every toy can play with them.</p><form class="row" id="newCollection"><input type="text" id="collectionName" placeholder="Name a new collection" aria-label="Name of the new collection" maxlength="60"><button class="btn" type="submit">Create</button></form>
    ${names.map(c=>{const ids=db.collections[c]||[];return `<div class="collection" data-name="${esc(c)}"><div class="line"><b>${esc(c)}</b><span class="row"><button class="btn small" type="button" data-play-c ${ids.length?'':'disabled'}>Play with it</button><button class="btn small" type="button" data-del-c>Delete</button></span></div><div class="chips">${ids.map(id=>`<button type="button" class="chip" data-drop-c="${+id}" aria-label="Remove ${esc(core.gameById(id)?.name||id)}">${esc(core.gameById(id)?.name||id)} ${icon('close')}</button>`).join('')||'<small>Empty so far.</small>'}</div><input type="search" data-find-c placeholder="Add a game to ${esc(c)}" aria-label="Add a game to ${esc(c)}"><div class="chips" data-hits></div></div>`}).join('')}`;
  const keep=()=>{core.save('gpCollections',db.collections);keepFocus(el,()=>collections(el,app));if(document.activeElement===document.body)$('#collectionName',el).focus({preventScroll:true})};
  $('#newCollection',el).onsubmit=e=>{e.preventDefault();const c=$('#collectionName',el).value.trim();if(!c)return;db.collections[c]??=[];keep()};
  el.oninput=e=>{if(!e.target.matches('[data-find-c]'))return;const t=e.target.value.trim().toLowerCase(),box=e.target.nextElementSibling;box.innerHTML=t.length<2?'':GAMES.filter(g=>g.name.toLowerCase().includes(t)).slice(0,8).map(g=>`<button type="button" class="chip" data-add-c="${g.appid}">Add ${esc(g.name)}</button>`).join('')||'<small>No game by that name.</small>'};
  el.onclick=e=>{const b=e.target.closest('button'),box=b?.closest('.collection');if(!box)return;const c=box.dataset.name,ids=db.collections[c]||[];
    if('playC' in b.dataset){tonight.deck='c:'+c;core.saveTonight();app.go(ids.length>=4?'play/knockout':ids.length>1?'play/wheel':'play/blur')}else if('delC' in b.dataset){if(confirm(`Delete the collection “${c}”?`)){delete db.collections[c];keep()}}
    else if(b.dataset.addC){db.collections[c]=[...new Set([...ids,+b.dataset.addC])];keep()}else if(b.dataset.dropC){db.collections[c]=ids.filter(x=>x!==+b.dataset.dropC);keep()}};
}

/* ---------- Settings ---------- */
function profile(){const data={version:3,exportedAt:new Date().toISOString(),storage:{}};for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(/^(sbp|gp)/.test(k))data.storage[k]=localStorage.getItem(k)}return data}
function importProfile(data){if(!data?.storage)throw new Error('it is not a profile from this app');for(const [k,v] of Object.entries(data.storage))if(/^(sbp|gp)/.test(k)&&typeof v==='string')localStorage.setItem(k,v);history.replaceState(null,'',location.pathname);location.reload()}
let covers=null;
function settings(el,app){
  const p=app.palette(),sw=(id,on,t,d)=>`<label class="switch"><input type="checkbox" id="${id}" ${on?'checked':''}><span>${t}${d?`<small>${d}</small>`:''}</span></label>`;
  el.innerHTML=`<header class="view-head"><h2>Settings</h2><p>Everything is kept in this browser. Nothing is sent anywhere.</p></header><div class="two">
    <section class="block"><h3>Palette</h3><p>Automatic follows your device.</p><div class="palettes" role="radiogroup" aria-label="Palette">${[['auto','Automatic','Day or dusk'],['day','Day','Bright and clean'],['dusk','Dusk','For a dim room'],['night','Night','As dark as it gets']].map(([k,t,d])=>`<label class="palette" data-swatch="${k}"><input type="radio" name="palette" value="${k}" ${p===k?'checked':''}><i></i><span><b>${t}</b><small>${d}</small></span></label>`).join('')}</div></section>
    <section class="block"><h3>Sound</h3>${sw('sound',sound.on,'Clicks, thuds and fanfares')}${haptics.can?sw('haptics',haptics.on,'Vibration'):''}</section>
    <section class="block"><h3>At sea</h3>${sw('ship',db.settings.shipMode,'At-sea mode','Leaves out multiplayer-only games until you turn it off.')}<p>The app works offline after the first visit, but only with covers you have already seen. Save them all before you leave shore.</p><div class="row"><button class="btn" type="button" id="saveCovers">${covers?`Saving covers, ${covers}`:'Save every cover for offline (about 65 MB)'}</button><button class="btn" type="button" id="install">Install as an app</button></div></section>
    <section class="block"><h3>Backup</h3><p>Picks, favorites, sessions, collections and everything the app has learned.</p><div class="row"><button class="btn" type="button" id="export">Save a backup file</button><label class="btn file">Restore from a file<input class="visually-hidden" type="file" id="import" accept="application/json"></label></div></section>
    <section class="block"><h3>Move to another device</h3><p>The link holds your whole profile. It stays in the part of the address that browsers never send to a server, so only share it with yourself.</p><div class="row"><button class="btn" type="button" id="sync">Copy a sync link</button></div></section>
    <section class="block"><h3>Keyboard</h3><dl class="keys"><dt>Space</dt><dd>Pick, spin, pull, drop: whatever the page does</dd><dt>← →</dt><dd>Choose a side, swipe a card, move the claw</dd><dt>/</dt><dd>Say what you want, on the front page</dd><dt>Esc</dt><dd>Close a game</dd></dl></section>
    <section class="block"><h3>About the data</h3><p>${GAMES.length} games. The library is a ${esc(core.PROFILE.source||'Steam')} snapshot of ${longDate(core.PROFILE.updated)}${core.PROFILE.recent?`, and the hours of what you played since then come from your public Steam profile, last changed on ${longDate(core.PROFILE.recent)}`:''}. Tags come from Steam users, and typed requests are matched against them on your device. Critic scores come from Wikipedia’s review tables, OpenCritic and Metacritic; IGN is left out. Lengths are ${core.TIMED?'IGDB’s times to finish and, without one, ':''}the median owner’s playtime from SteamSpy, which only counts as a length where few people leave the game early.</p></section></div>`;
  $$('[name="palette"]',el).forEach(r=>r.onchange=()=>app.setPalette(r.value));$('#sound',el).onchange=e=>setSound(e.target.checked);$('#haptics',el)?.addEventListener('change',e=>setHaptics(e.target.checked));
  $('#ship',el).onchange=e=>{db.settings.shipMode=e.target.checked;core.saveSettings();app.refresh();toast(e.target.checked?'Multiplayer-only games are out of range':'Every game is back in range')};
  $('#export',el).onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(profile(),null,2)],{type:'application/json'}));a.download=`game-picker-${core.dayKey()}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);toast('Backup saved')};
  $('#import',el).onchange=async e=>{try{importProfile(JSON.parse(await e.target.files[0].text()))}catch(err){toast(`Could not restore that file: ${err instanceof SyntaxError?'it is not valid JSON':err.message}`)}};
  $('#sync',el).onclick=async()=>{const link=`${location.origin}${location.pathname}#sync=${btoa(unescape(encodeURIComponent(JSON.stringify(profile()))))}`;try{await navigator.clipboard.writeText(link);toast(link.length>8000?'Copied. It is a long link, so a backup file may travel better':'Sync link copied')}catch{prompt('Copy this link:',link)}};
  $('#install',el).onclick=async()=>{if(app.install){app.install.prompt();await app.install.userChoice;app.install=null}else toast('Use your browser’s menu, then “Add to Home screen” or “Install app”')};
  $('#saveCovers',el).onclick=async()=>{
    if(covers)return;if(!navigator.serviceWorker?.controller){toast('Reload the page once, then try again');return}
    let n=0,failed=0;const todo=[...GAMES],say=()=>{covers=`${n} of ${GAMES.length}`;const b=$('#saveCovers');if(b)b.textContent=`Saving covers, ${covers}`};say();
    await Promise.all(Array.from({length:8},async()=>{while(todo.length){try{const g=todo.pop(),r=await fetch(core.poster(g)||core.header(g),{mode:'cors',credentials:'omit'});if(!r.ok)failed++}catch{failed++}n++;if(n%10===0)say()}}));
    covers=null;const b=$('#saveCovers');if(b)b.textContent=failed>20?`Saved, but ${failed} covers were missing`:'Every cover is saved';toast(`Saved ${GAMES.length-failed} covers`);
  };
}
export const views={library,log,settings,importProfile};
