// The library, everything the app remembers, and how a game gets picked. No DOM in here.

const root=globalThis;
export const GAMES=(root.GAMES||[]).map(g=>({...g,rating:g.rating??null,coop:!!g.coop,wheelEligible:g.wheelEligible!==false}));
export const PROFILE=root.PROFILE||{};
/* The account's age, from the day it was made: a number in the data would stand still between full refreshes. */
export const accountYears=()=>PROFILE.since?(Date.now()-new Date(PROFILE.since+'T12:00:00'))/(365.25*864e5):PROFILE.years||0;
export const STATS=root.STATS||{count:GAMES.length,hours:GAMES.reduce((a,g)=>a+g.hours,0),unplayed:GAMES.filter(g=>!g.hours).length};
const TAGS=root.TAGS||{names:[],by:{}},CRITICS=root.CRITICS||{outlets:[],by:{}},ART=root.ART||{},LENGTHS=root.LENGTHS||{};
const BY_ID=new Map(GAMES.map(g=>[g.appid,g]));
export const gameById=id=>BY_ID.get(+id);
export const DAY=86400000;

export const TIERS={must:'Must play',taste:'Your taste',try:'Try it',skip:'Probably skip',played:'Played enough'};
export const MOODS={chill:'Chill',story:'Story',explore:'Exploration',strategy:'Strategy',souls:'Souls pain',sweat:'Sweaty',brainoff:'Brain off',sandbox:'Sandbox',medieval:'Medieval',horror:'Horror',multi:'Multiplayer'};
export const STATUSES={unplayed:'Never launched',tried:'Tried',playing:'Playing',finished:'Finished',dropped:'Dropped'};

/* ---------- What is remembered (localStorage keys are unchanged since the first version) ---------- */
const storage=root.localStorage;
export const load=(k,f)=>{try{return JSON.parse(storage.getItem(k))??f}catch{return f}};
export const save=(k,v)=>{try{storage.setItem(k,JSON.stringify(v))}catch{}};
export const forget=k=>{try{storage.removeItem(k)}catch{}};

export const db={
  favs:new Set(load('sbpFavs',[])),pins:new Set(load('sbpPins',[])),history:load('sbpHistory',[]),
  feedback:load('sbpFeedback',{}),statuses:load('sbpStatuses',{}),cooldowns:load('sbpCooldowns',{}),
  dodges:load('sbpDodges',{}),commitment:load('sbpCommitment',null),
  sessions:load('gpSessions',[]),daily:load('gpDaily',{}),bingo:load('gpBingo',{}),collections:load('gpCollections',{}),
  flags:load('gpFlags',{}),resurrections:load('gpResurrections',0),
  settings:{shipMode:false,randomEvent:null,...load('gpSettings',{})}
};
export const saveSettings=()=>save('gpSettings',db.settings);

/* ---------- Tonight: the sentence and the fine-tuning under it ---------- */
export const DEFAULTS={time:'any',length:'any',mood:'any',energy:'normal',device:'any',company:'any',play:'under2',rating:'80',critics:'0',deck:'tonight',
  risk:'balanced',special:'none',tier:'all',size:'20',recent:'10',cooldown:'7',weighted:true,favs:false,pins:false,noReroll:false,terms:[],typed:null};
// typed: what a typed request changed among the lasting settings, as {setting: value before it}. It ends with the request.
const LASTING=['device','play','rating','critics','size','recent','cooldown','weighted']; // the rest is about tonight and expires
export function loadTonight(now=Date.now()){
  const saved=load('sbpTonight',null),out={...DEFAULTS,terms:[]};
  if(!saved){ // first run of this version: carry over what the old one kept
    const s=db.settings,mods=new Set(s.modifiers||[]);
    if(s.energy)out.energy=s.energy;if(s.device)out.device=s.device;
    if(mods.has('unplayed'))out.play='unplayed';if(mods.has('rating90'))out.rating='90';
    if(mods.has('nomulti'))out.company='solo';if(mods.has('forgotten'))out.special='archaeology';
    return out;
  }
  const fresh=now-(saved.at||0)<12*3600000;
  for(const k of Object.keys(DEFAULTS))if(k in saved&&(fresh||LASTING.includes(k)))out[k]=saved[k];
  if(!fresh)Object.assign(out,saved.typed||{});
  out.terms=(Array.isArray(out.terms)?out.terms:[]).filter(t=>t&&t.id!=null&&['tag','mood','like'].includes(t.type));
  return out;
}
export const tonight=loadTonight();
/* Only a real change keeps the evening alive; just opening the page does not. */
export function saveTonight(){const old=load('sbpTonight',null),now=JSON.stringify(tonight);if(old&&JSON.stringify({...old,at:undefined})===now)return;save('sbpTonight',{...tonight,at:Date.now()})}
export function resetTonight(){Object.assign(tonight,DEFAULTS,{terms:[]});saveTonight()}

/* ---------- Game knowledge: Steam tags, plus hand-picked name lists that always win ---------- */
const WORDS={
  souls:['dark souls','elden ring','lies of p','nioh','blasphemous','hollow knight','salt and sanctuary','lords of the fallen','mortal shell','remnant','sekiro','souls'],
  strategy:['hearts of iron','age of empires','civilization','total war','company of heroes','rimworld','manor lords','crusader kings','europa universalis','stellaris','xcom','warhammer 40,000: rogue trader','dyson sphere','factorio','satisfactory','frostpunk','planetary annihilation','star wars™ empire at war'],
  medieval:['mount & blade','mordhau','kingdom come','chivalry','medieval','manor lords','crusader kings','bannerlord','warband'],
  sandbox:['minecraft','terraria','garry','stormworks','astroneer','space engineers','beamng','kenshi','rimworld','satisfactory','factorio','no man','teardown','scrap mechanic','project zomboid','starbound'],
  story:['detroit','road 96','life is strange','soma','dishonored','bioshock','witcher','mass effect','cyberpunk','red dead','yakuza','persona','final fantasy','metal gear','tomb raider','half-life','portal','stray','undertale','ori','firewatch','walking dead','disco elysium','alan wake','control','plague tale','the alters'],
  chill:['euro truck','stardew','tiny terraces','astroneer','slime rancher','house flipper','powerwash','dorfromantik','unpacking','townscaper','cities: skylines','planet zoo','planet coaster','farming simulator','a short hike','abzu'],
  sweat:['counter-strike','pubg','tarkov','mordhau','brawlhalla','marvel rivals','paladins','team fortress','battlefield','rainbow six','apex','dead by daylight','for honor','rocket league'],
  brainoff:['brotato','vampire survivors','deep rock galactic: survivor','megabonk','bloons','balatro','holocure','20 minutes till dawn','risk of rain','muse dash'],
  explore:['skyrim','oblivion','fallout','no man','subnautica','outer wilds','witcher','elden ring','kenshi','astroneer','sea of thieves','tomb raider','assassin','horizon','dying light','stalker','metro','dragon age','kingdom come'],
  multi:['team fortress','pubg','mordhau','arc raiders','paladins','sea of thieves','brawlhalla','warframe','battlefield','marvel rivals','deep rock','r.e.p.o.','stick fight','town of salem','left 4 dead','payday','helldivers','rocket league','counter-strike','terraria','deadlock']
};
/* Listed with a single-player mode on Steam, but no use without a connection: Brawlhalla, Warframe, Battlefield 6, Counter-Strike Nexon. */
const ONLINE_ONLY=new Set([291550,230410,2807960,273110]);
const LONGFORM=[...WORDS.strategy,...WORDS.story,...WORDS.explore,'path of exile','elder scrolls','divinity','baldur','persona'];
const QUICK=[...WORDS.brainoff,...WORDS.sweat,'portal','half-life','brawlhalla','stick fight','town of salem','left 4 dead','r.e.p.o.'];
const has=(name,list)=>list.some(x=>name.includes(x));

export const tagsOf=g=>(TAGS.by[g.appid]||[]).map(i=>TAGS.names[i]);
export const TAG_NAMES=TAGS.names;
const INFO=new Map();
export function info(g){
  let c=INFO.get(g.appid);if(c)return c;
  const n=g.name.toLowerCase(),moods=new Set(g.m||[]),steam=new Set([...tagsOf(g),...(g.tags||[])]);
  for(const [mood,list] of Object.entries(WORDS))if(has(n,list))moods.add(mood);
  if(g.coop||g.mp===2)moods.add('multi');
  if(/simulator|truck|farming|builder|factory|planet|city|cities/.test(n))moods.add('chill');
  if(['Horror','Survival Horror','Psychological Horror'].some(t=>steam.has(t)))moods.add('horror');
  const session=has(n,QUICK)?'quick':has(n,LONGFORM)?'long':(g.s||'medium');
  const age=(g.hours<1?25:0)+(g.appid<600000?18:g.appid<1200000?8:0)+(g.rating>=85?6:0);
  c={moods,steam,session,age,mpOnly:g.mp===2||ONLINE_ONLY.has(g.appid)};INFO.set(g.appid,c);return c;
}
export const SESSION_TEXT={quick:'short sessions',medium:'an hour or two',long:'long sittings'};

/* ---------- Critics. IGN is left out when the data is built (tools/update_critics.py). ---------- */
export const OUTLETS=CRITICS.outlets;
/* {c: score out of 100, s: [[outlet, "9/10", 90], ...], mc: Metacritic, oc: OpenCritic, rec: % who recommend it, w: article} */
export const criticsOf=g=>CRITICS.by[g.appid]||null;
export const criticScore=g=>CRITICS.by[g.appid]?.c??null;
export const outletScore=(g,i)=>CRITICS.by[g.appid]?.s?.find(x=>x[0]===i)||null;
/* Takes the whole entry: a remaster without averages of its own only has the original's reviews, and has to say so. */
export const verdict=({c,of,mc,oc})=>{const it=of&&!mc&&!oc?'the original':'it';return c>=90?`Critics adored ${it}`:c>=80?`Critics loved ${it}`:c>=70?`Critics liked ${it}`:c>=60?`Critics were split${it==='it'?'':' on the original'}`:`Critics were not kind${it==='it'?'':' to the original'}`};

/* ---------- How long a game takes. Built by tools/update_lengths.py. ----------
   hours is what is shown: IGDB's time to finish (finish: true) or, without it, the typical playtime from SteamSpy.
   sure is what an upper limit goes by: hours, or 0 where the typical playtime mostly says how soon people gave up. */
export function lengthOf(g){
  const l=LENGTHS[g.appid];if(!l)return null;const [typical=0,settled=0,hltb=0,story=0,normal=0,all=0]=l,end=!noEnd(g),finish=end&&(story||normal)||0;
  return {typical,hltb,story,normal,all,finish:!!finish,hours:finish||typical,sure:end?finish||(settled?typical:0):0};
}
export const TIMED=Object.values(LENGTHS).some(l=>l[3]||l[4]); // whether times to finish have been loaded
const ENDLESS=['Massively Multiplayer','Battle Royale','MOBA','e-sports'];
/* Nothing to finish: online worlds and matches. A co-op story has an end even though nobody plays it alone. */
export function noEnd(g){
  const tags=[...info(g).steam],near=(t,n=99)=>{const i=tags.indexOf(t);return i>=0&&i<n},online=info(g).mpOnly;
  if(near('MMORPG'))return true;
  if(near('Story Rich',online?9:99)||near('Co-op Campaign',9)||near('Escape Room')||near('Turn-Based Strategy',9)&&near('Singleplayer',9))return false;
  return online||!near('Singleplayer',8)&&ENDLESS.some(t=>near(t));
}
export const lengthText=h=>h<.95?`${Math.max(5,Math.round(h*12)*5)} min`:h<10?`${+h.toFixed(1)} h`:`${Math.round(h)} h`;
const LENGTH={evening:4.5,weekend:12,weeks:25};
/* A game without an end never fits an upper limit, whatever its players have on the clock. */
export function lengthFits(g,want){
  const l=lengthOf(g);if(want==='any')return true;if(want==='long')return noEnd(g)||(l?.hours||0)>=25;return !!l?.sure&&l.sure<=LENGTH[want];
}
/* It might fit: nobody knows its length, and the typical player is not past the limit already. */
export const lengthUnknown=(g,want)=>want in LENGTH&&!noEnd(g)&&!lengthOf(g)?.sure&&(lengthOf(g)?.hours||0)<=LENGTH[want];
/* Played for nearly its usual length, or a little past it, and never called finished. */
export const nearlyDone=g=>{const h=lengthOf(g)?.sure||0;return h>=3&&g.hours>=h*.8&&g.hours<h*1.3&&!['finished','dropped'].includes(statusOf(g))};

/* ---------- Similarity: games described by their Steam tags, rare tags counting most ---------- */
const vectors=new Map(),df=new Map();
for(const row of Object.values(TAGS.by))for(const i of row)df.set(i,(df.get(i)||0)+1);
function vector(g){
  let v=vectors.get(g.appid);if(v)return v;
  v=new Map();let sum=0;(TAGS.by[g.appid]||[]).forEach((i,rank)=>{const w=(1-rank/22)*Math.log(1+GAMES.length/df.get(i));v.set(i,w);sum+=w*w});
  const len=Math.sqrt(sum)||1;for(const [k,w] of v)v.set(k,w/len);vectors.set(g.appid,v);return v;
}
export function similarity(a,b){const x=vector(a),y=vector(b);let s=0;for(const [k,w] of x)if(y.has(k))s+=w*y.get(k);return s}
export function sharedTags(a,b,n=3){const x=vector(a),y=vector(b);return [...x].filter(([k])=>y.has(k)).map(([k,w])=>[TAGS.names[k],w*y.get(k)]).sort((p,q)=>q[1]-p[1]).slice(0,n).map(p=>p[0])}
export function similarTo(g,n=6,filter=()=>true){
  return GAMES.filter(x=>x.appid!==g.appid&&x.wheelEligible&&filter(x)).map(x=>[x,similarity(g,x)]).filter(p=>p[1]>.12).sort((a,b)=>b[1]-a[1]).slice(0,n).map(p=>p[0]);
}
const likeSets=new Map();
function likeSet(id){let s=likeSets.get(id);if(!s){const g=gameById(id);s=new Set(g?similarTo(g,90).map(x=>x.appid):[]);likeSets.set(id,s)}return s}

/* ---------- Per-game state ---------- */
export const isJailed=g=>(db.dodges[g.appid]||0)>=5;
export const statusOf=g=>db.statuses[g.appid]||(g.hours===0?'unplayed':g.hours>=10?'playing':'tried');
export const isCooling=g=>(db.cooldowns[g.appid]||0)>Date.now();
export function setStatus(g,status){db.statuses[g.appid]=status;save('sbpStatuses',db.statuses)}
export function toggle(set,g){const s=db[set];s.has(g.appid)?s.delete(g.appid):s.add(g.appid);save(set==='favs'?'sbpFavs':'sbpPins',[...s]);return s.has(g.appid)}
export function dodge(g){db.dodges[g.appid]=(db.dodges[g.appid]||0)+1;save('sbpDodges',db.dodges)}
export function giveFeedback(g,kind){
  const f=db.feedback[g.appid]||{play:0,love:0,skip:0,notToday:0};f[kind]=(f[kind]||0)+1;db.feedback[g.appid]=f;save('sbpFeedback',db.feedback);
  if((kind==='play'||kind==='love')&&isJailed(g)){db.dodges[g.appid]=0;save('sbpDodges',db.dodges)} // facing it gets it out of jail
  if(kind==='play')setStatus(g,'playing');
  if(kind==='love')setStatus(g,'finished');
  if(kind==='skip'){dodge(g);setStatus(g,'dropped')}
  if(kind==='notToday'){dodge(g);db.cooldowns[g.appid]=Date.now()+(+tonight.cooldown||7)*DAY;save('sbpCooldowns',db.cooldowns)}
}
export function recordPick(g){db.history.unshift({appid:g.appid,name:g.name,at:new Date().toISOString()});db.history=db.history.slice(0,100);save('sbpHistory',db.history)}
/* Hours as the chart sees them: Steam's snapshot, raised by what you told the app since. */
export function charted(g){const s=db.statuses[g.appid];return Math.max(g.hours,s==='finished'?4:s==='playing'?2.2:s==='tried'?.6:0)}

/* ---------- Which games are in the running ---------- */
const PLAY={under2:g=>g.hours<2,unplayed:g=>g.hours===0,under5:g=>g.hours<5,under10:g=>g.hours<10,all:()=>true};
const TIME={any:()=>true,30:g=>info(g).session==='quick',60:g=>info(g).session!=='long',180:g=>info(g).session!=='quick'||g.hours<10,night:g=>info(g).session==='long'||g.hours>=5};
const SPECIAL={none:()=>true,hidden:g=>g.hours<2&&(g.rating||0)>=88,finish:g=>g.hours>=1&&g.hours<=10,archaeology:g=>g.hours<1&&info(g).age>=25};
const EVENT={jail:isJailed,rating:g=>(g.rating||0)>=90,forgotten:g=>g.hours<1};
function termMatch(g,t){
  const hit=t.type==='like'?likeSet(t.id).has(g.appid):t.type==='mood'?info(g).moods.has(t.id):info(g).steam.has(t.id);
  return t.not?!hit:hit;
}
/* Every rule as [key, test]. relaxations() switches them off one at a time to explain an empty chart. */
function rules(F){
  const out=[],recent=new Set(db.history.slice(0,+F.recent||0).map(x=>x.appid));
  if(F.favs)out.push(['favs',g=>db.favs.has(g.appid)]);
  if(F.pins)out.push(['pins',g=>db.pins.has(g.appid)]);
  if(F.company==='friends')out.push(['company',g=>info(g).moods.has('multi')]);
  if(F.company==='solo')out.push(['company',g=>!info(g).mpOnly]);
  if(db.settings.shipMode)out.push(['ship',g=>!info(g).mpOnly]);
  if(recent.size)out.push(['recent',g=>!recent.has(g.appid)]);
  if(db.settings.randomEvent)out.push(['event',EVENT[db.settings.randomEvent.type]||(()=>true)]);
  (F.terms||[]).forEach((t,i)=>out.push(['term:'+i,g=>termMatch(g,t)]));
  if(F.risk==='chaos')return out;
  if(F.play!=='all')out.push(['play',PLAY[F.play]]);
  if(F.time!=='any')out.push(['time',TIME[F.time]]);
  if(F.mood!=='any')out.push(['mood',g=>info(g).moods.has(F.mood)]);
  if(F.special!=='none')out.push(['special',SPECIAL[F.special]]);
  if(+F.rating)out.push(['rating',g=>g.rating==null||g.rating>=+F.rating]);
  if(F.length!=='any')out.push(['length',g=>lengthFits(g,F.length)]);
  if(+F.critics)out.push(['critics',g=>(criticScore(g)??0)>=+F.critics]);
  if(F.tier!=='all')out.push(['tier',g=>g.tier===F.tier]);
  if(F.risk==='safe')out.push(['risk',g=>(g.rating||0)>=82&&g.score>=58]);
  if(F.energy==='dead')out.push(['energy',g=>{const i=info(g);return i.session==='quick'||i.moods.has('chill')||i.moods.has('brainoff')}]);
  return out;
}
const free=()=>GAMES.filter(g=>g.wheelEligible&&!isCooling(g));
export function pool(F=tonight){const r=rules(F);return free().filter(g=>r.every(([,test])=>test(g)))}
/* When nothing matches: which single rule to drop, best first, as [key, games it would bring back]. */
export function relaxations(F=tonight){
  const r=rules(F),base=free();
  return r.map(([key],i)=>[key,base.filter(g=>r.every(([,test],j)=>j===i||test(g))).length]).filter(x=>x[1]).sort((a,b)=>b[1]-a[1]);
}
export function relax(key,F=tonight){
  if(key.startsWith('term:'))F.terms.splice(+key.slice(5),1);
  else if(key==='ship'){db.settings.shipMode=false;saveSettings()}
  else if(key==='event'){db.settings.randomEvent=null;saveSettings()}
  else{F[key]={play:'all',rating:'0',recent:'0',critics:'0'}[key]??DEFAULTS[key];if(F.typed)delete F.typed[key]}
}

/* ---------- Odds. One list of reasons is both the maths and the explanation. ---------- */
export function weigh(g,F=tonight){
  const i=info(g),m=i.moods,f=db.feedback[g.appid]||{},rows=[];
  const add=(label,v)=>{if(v)rows.push([label,v])},sum=()=>rows.reduce((a,r)=>a+r[1],0);
  add('Starting score',Math.max(3,(g.score||50)-42));
  add('Player rating',((g.rating||70)-65)*.35);
  if(criticScore(g)!=null)add('Critics',(criticScore(g)-74)*.45);
  add('How you reacted before',(f.play||0)*8+(f.love||0)*22-(f.skip||0)*12-(f.notToday||0)*5);
  if(db.pins.has(g.appid))add('You pinned it',18);
  if(db.favs.has(g.appid))add('It is a favorite',10);
  if(isJailed(g))add('You keep turning it down',12);
  if(F.risk==='safe')add('Safe pick bonus',(g.rating||0)*.18+g.score*.2);
  if(F.risk==='wildcard')add('Wildcard turns the odds around',Math.max(4,55-sum())+(g.hours<2?15:0)-sum());
  if(F.risk==='chaos')return {rows:[['Chaos: every game counts the same',1]],total:1};
  if(F.special==='archaeology')add('Long forgotten',i.age);
  if(F.energy==='locked'&&(m.has('sweat')||m.has('souls')||m.has('strategy')||i.session==='long'))add('You said you are wide awake',15);
  if(F.energy==='dead'&&(m.has('chill')||m.has('brainoff')||i.session==='quick'))add('Easy on a tired head',18);
  if(F.device==='handheld'){
    if(i.session==='quick'||m.has('chill')||m.has('brainoff'))add('Good on a handheld',16);
    if(g.ctl)add('Controller support',6);
    if(m.has('strategy')&&i.session==='long')add('Awkward on a handheld',-10);
  }
  if(F.device==='controller'){
    if(g.ctl===2||m.has('souls')||m.has('story')||m.has('explore'))add(g.ctl===2?'Full controller support':'Suits a controller',15);
    if(g.ctl===0&&!m.has('souls'))add('No controller support listed',-8);
  }
  if(F.device==='kbm'&&(m.has('strategy')||m.has('sweat')||m.has('sandbox')))add('Made for keyboard and mouse',15);
  return {rows,total:Math.max(1,sum())};
}
export const weight=(g,F=tonight)=>weigh(g,F).total;
export function shuffled(a){const out=[...a];for(let i=out.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[out[i],out[j]]=[out[j],out[i]]}return out}
export function pickIndex(ws){let r=Math.random()*ws.reduce((a,b)=>a+b,0);for(let i=0;i<ws.length;i++){r-=ws[i];if(r<=0)return i}return ws.length-1}
export function draw(arr,n,F=tonight){
  if(n>=arr.length)return shuffled(arr);
  const left=[...arr],ws=left.map(g=>F.weighted?weight(g,F):1),out=[];
  while(out.length<n&&left.length){const i=pickIndex(ws);out.push(left.splice(i,1)[0]);ws.splice(i,1)}
  return out;
}
export const shortlistSize=(len,F=tonight)=>F.size==='all'?len:Math.min(len,+F.size);
/* The winner and its honest chance within the shortlist. */
export function choose(list,F=tonight){const ws=list.map(g=>F.weighted?weight(g,F):1),i=pickIndex(ws);return {game:list[i],chance:ws[i]/ws.reduce((a,b)=>a+b,0)}}

/* ---------- Saying why, in plain words ---------- */
const plural=(n,w)=>`${n} ${w}${n===1?'':'s'}`;
export const hoursText=h=>!h?'Never launched':h<1?`${Math.max(1,Math.round(h*60))} min`:`${h.toFixed(h<10?1:0)} h`;
const rated=GAMES.map(g=>g.rating).filter(r=>r!=null).sort((a,b)=>a-b);
export function betterThan(r){let lo=0,hi=rated.length;while(lo<hi){const m=(lo+hi)>>1;rated[m]<r?lo=m+1:hi=m}return rated.length?lo/rated.length:0}
const veterans=GAMES.filter(g=>g.hours>=10);
export function closestVeteran(g){let best=null,s=.34;for(const v of veterans){if(v.appid===g.appid)continue;const x=similarity(g,v);if(x>s){s=x;best=v}}return best}
const listWords=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' and '+a[a.length-1];
export function reasons(g,F=tonight){
  const i=info(g),out=[],h=g.hours,dodges=db.dodges[g.appid]||0,l=lengthOf(g),over=['finished','dropped'].includes(db.statuses[g.appid]),much=l?.sure&&h>=l.sure/2;
  out.push(h===0?(statusOf(g)==='unplayed'?'You own it and have never launched it.':`Steam's snapshot says never launched, but you marked it ${STATUSES[statusOf(g)].toLowerCase()} here.`)
    :over?`You marked it ${db.statuses[g.appid]} here, after ${hoursText(h)}.`
    :h<1&&!much?`You gave it ${plural(Math.max(1,Math.round(h*60)),'minute')} once and left.`
    :h<2&&!much?`You played it for ${h.toFixed(1)} hours, not long enough to judge it.`
    :h<10?`You are ${h<1?hoursText(h):h.toFixed(1)+' hours'} in, so there is something to come back to.`
    :`You already have ${Math.round(h)} hours in it.`);
  if(noEnd(g))out.push(l?.typical?`It has no end, and the typical player has ${lengthText(l.typical)} in it.`:'It has no end.');
  else if(l?.hours){
    const t=lengthText(l.hours),part=h/l.hours,fit=l.hours<=4.5?'one evening':l.hours<=12?'a weekend':'';
    out.push(l.finish?`${l.story?'The story':'A normal playthrough'} takes about ${t}${over?'':part>=.9&&part<1.1?', so you should be close to the end':part>=.1&&part<.9?`, so you are roughly ${Math.round(part*100)}% through`:fit&&h<1?`, so ${fit} would do`:''}.`
      :part>1.25?`The typical player stops at about ${t}, so you have gone further than most.`:`The typical player spends about ${t} with it.`);
  }
  if(g.rating!=null){
    const p=betterThan(g.rating),on=g.rs?'on Steam':'on SteamDB';
    out.push(p>=.95?`At ${g.rating.toFixed(0)}% ${on} it is among the best-rated things you own.`
      :p>=.5?`It is rated ${g.rating.toFixed(0)}% ${on}, higher than ${Math.round(p*100)}% of your library.`
      :g.rating>=78?`It is rated ${g.rating.toFixed(0)}% ${on}, which is solid, though more than half your library scores higher.`
      :`Its ${g.rating.toFixed(0)}% ${on} is low for your library, so call it a gamble.`);
  }else out.push('Too few players have rated it to say, so you would be finding out for yourself.');
  const cr=criticsOf(g);if(cr?.c!=null){const best=cr.s?.length>=3&&[...cr.s].sort((a,b)=>b[2]-a[2])[0];out.push(`${verdict(cr)}${best&&best[2]>=80?`, with ${best[1]} from ${OUTLETS[best[0]]}`:cr.c?` (${cr.c} out of 100)`:''}.`)}
  const like=(F.terms||[]).find(t=>t.type==='like'&&!t.not&&t.id!==g.appid);
  if(like&&likeSet(like.id).has(g.appid)){const o=gameById(like.id);out.push(`Like ${o.name}, it is ${listWords(sharedTags(g,o))}.`)}
  else{const v=closestVeteran(g);if(v)out.push(`You have ${Math.round(v.hours)} hours in ${v.name}, and this shares ${listWords(sharedTags(g,v))} with it.`)}
  if(F.time==='30'&&i.session==='quick')out.push('It works in short sessions, so half an hour is enough.');
  else if(F.time==='night'&&i.session==='long')out.push('It wants a long sitting, and you have one.');
  else if(F.energy==='dead'&&(i.moods.has('chill')||i.moods.has('brainoff'))&&!i.moods.has('souls')&&!i.steam.has('Difficult')&&!i.steam.has('Souls-like'))out.push('It will not ask much of you.');
  if(isJailed(g))out.push(`You have turned it down ${dodges} times now.`);
  else if(db.pins.has(g.appid))out.push('You pinned it, so part of you wants this.');
  return out.slice(0,6);
}

/* ---------- Decks: what a picking game is played with ---------- */
const eligible=()=>GAMES.filter(g=>g.wheelEligible&&!isCooling(g));
export const DECKS={
  tonight:['Tonight’s range',()=>pool()],
  darlings:['Critics loved it, you never played it',()=>eligible().filter(g=>(criticScore(g)??0)>=85&&statusOf(g)==='unplayed')],
  finish:['Started and left',()=>eligible().filter(g=>g.hours>=3&&g.hours<=35&&!['finished','dropped'].includes(statusOf(g))&&(info(g).moods.has('story')||info(g).session==='long'))],
  evening:['Done in one evening',()=>eligible().filter(g=>lengthFits(g,'evening')&&g.hours<1&&((g.rating||0)>=80||(criticScore(g)||0)>=75))],
  nearly:['Probably close to the end',()=>eligible().filter(nearlyDone)],
  short:['Short sessions',()=>eligible().filter(g=>info(g).session==='quick'&&(g.rating||0)>=80&&g.hours<5)],
  coop:['Co-op with friends',()=>eligible().filter(g=>g.coop&&(g.rating||0)>=75)],
  couch:['Couch co-op',()=>eligible().filter(g=>g.coop&&(g.cm||'').includes('l'))],
  pinned:['Pinned',()=>eligible().filter(g=>db.pins.has(g.appid))],
  favs:['Favorites',()=>eligible().filter(g=>db.favs.has(g.appid))],
  second:['Second chances (dropped)',()=>wrecks().filter(g=>g.wheelEligible&&!isCooling(g))],
  jail:['Game Jail',()=>GAMES.filter(g=>isJailed(g)&&!isCooling(g))],
  dodged:['The ones you dodge',()=>eligible().filter(g=>db.dodges[g.appid]).sort((a,b)=>db.dodges[b.appid]-db.dodges[a.appid]).slice(0,16)],
  all:['The whole library',eligible]
};
export const deckNames=()=>[...Object.entries(DECKS).map(([k,[n]])=>[k,n]),...Object.keys(db.collections).map(c=>['c:'+c,c])];
export function deck(id=tonight.deck){
  if(id?.startsWith('c:'))return (db.collections[id.slice(2)]||[]).map(gameById).filter(g=>g&&!isCooling(g));
  return (DECKS[id]||DECKS.tonight)[1]();
}

/* ---------- Commitment ---------- */
export function commitment(){if(db.commitment&&db.commitment.until<=Date.now()){db.commitment=null;forget('sbpCommitment')}return db.commitment}
export function commit(g){db.commitment={appid:g.appid,name:g.name,until:Date.now()+30*60000};save('sbpCommitment',db.commitment)}

/* ---------- Every tenth pick a surprise rule holds for a few picks ---------- */
export const WEATHER={rating:['Rating rush','only games rated 90% or better'],forgotten:['Archaeology hour','only games with under an hour on them'],jail:['Jailbreak','the pick comes from Game Jail']};
export function weatherAfterPick(){
  const ev=db.settings.randomEvent;if(ev){ev.remaining--;if(ev.remaining<=0)db.settings.randomEvent=null;saveSettings()}
  const n=db.history.length;if(db.settings.randomEvent||!n||n%10)return null;
  const fired=load('gpEventsFired',[]);if(fired.includes(n))return null;save('gpEventsFired',[...fired,n]);
  let type=['rating','forgotten','jail'][Math.floor(Math.random()*3)];if(type==='jail'&&!GAMES.some(isJailed))type='rating';
  db.settings.randomEvent={type,remaining:type==='jail'?1:3};saveSettings();return type;
}

/* ---------- Sessions, daily, milestones ---------- */
export const dayKey=(d=new Date())=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
export const minutesText=m=>m<60?`${Math.round(m)} min`:`${Math.floor(m/60)} h ${Math.round(m%60)} min`;
export const activeSession=()=>load('gpActiveSession',null);
export const FORGOTTEN=12*3600000; // a clock that has run this long was left on by mistake
/* Returns what happened to another game's clock that was still running: {name, minutes}, with 0 minutes if it was forgotten. */
export function startSession(g){
  const a=activeSession(),old=a&&Date.now()-a.start>FORGOTTEN;if(a?.appid===g.appid&&!old)return null;
  const logged=a&&a.appid!==g.appid?{name:a.name,minutes:old?0:stopSession()}:null;save('gpActiveSession',{appid:g.appid,name:g.name,start:Date.now(),planned:0});return logged}
export const dropSession=()=>forget('gpActiveSession');
export function stopSession(){
  const a=activeSession();if(!a)return null;const end=Date.now(),minutes=Math.max(1,(end-a.start)/60000);
  db.sessions.unshift({appid:a.appid,name:a.name,start:a.start,end,minutes});db.sessions=db.sessions.slice(0,1000);save('gpSessions',db.sessions);forget('gpActiveSession');return minutes;
}
function hash(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return Math.abs(h>>>0)}
export function dailyGame(day=dayKey()){
  const kept=db.daily[day]&&gameById(db.daily[day].appid);if(kept)return kept;
  const c=GAMES.filter(g=>g.wheelEligible&&g.hours<10&&(g.rating==null||g.rating>=78)&&!['finished','dropped'].includes(statusOf(g)));
  const g=c[hash(day)%Math.max(1,c.length)]||GAMES[0];
  if(day===dayKey()){db.daily[day]={appid:g.appid};save('gpDaily',db.daily)} // settled for the day, whatever you mark later
  return g;
}
export function completeDaily(){const k=dayKey();db.daily[k]={appid:dailyGame(k).appid,completed:true,completedAt:new Date().toISOString()};save('gpDaily',db.daily)}
export function dailyStreak(){ // today only counts once it is done, but an unfinished today does not break the run
  let n=0;const d=new Date();if(!db.daily[dayKey(d)]?.completed)d.setDate(d.getDate()-1);
  while(n<3650&&db.daily[dayKey(d)]?.completed){n++;d.setDate(d.getDate()-1)}return n;
}
export const statusCounts=()=>{const c={unplayed:0,tried:0,playing:0,finished:0,dropped:0};for(const g of GAMES)c[statusOf(g)]++;return c};
export const BINGO=['Try a never-played game','Play 30+ minutes','Play a 90%+ rated game','Play something chill','Play something competitive','Play a souls-like','Play a strategy game','Play multiplayer','Play a hidden gem','Finish one game','Give a dropped game another go','Favorite a new game','Free space','Play after 11 PM','Play a game under 2 h','Play 60+ minutes','Accept a mystery cover','Open a booster pack','Face a game from Game Jail','Make a collection','Play on a handheld','Pick with wildcard risk','Finish a daily game','Try 3 different games','Play 2+ hours in one go'];
export function bingoLines(){
  const on=i=>i===12||!!db.bingo[i],r5=[0,1,2,3,4],lines=[...r5.map(r=>r5.map(c=>r*5+c)),...r5.map(c=>r5.map(r=>r*5+c)),[0,6,12,18,24],[4,8,12,16,20]];
  return lines.filter(l=>l.every(on)).length;
}
export function milestones(){
  const c=statusCounts(),total=db.sessions.reduce((a,s)=>a+s.minutes,0),late=db.sessions.some(s=>{const h=new Date(s.start).getHours();return h>=23||h<5});
  return [['First pick',db.history.length>=1],['25 picks',db.history.length>=25],['First session tracked',db.sessions.length>=1],['Five sessions',db.sessions.length>=5],['Ten hours tracked',total>=600],['First finish',c.finished>=1],['Five finishes',c.finished>=5],['Ten favorites',db.favs.size>=10],['Gave a second chance',db.resurrections>=1],['Three-day streak',dailyStreak()>=3],['Bingo',bingoLines()>=1],['Made a collection',Object.keys(db.collections).length>=1],['Played past 11 PM',late],['Three hours in one go',db.sessions.some(s=>s.minutes>=180)],['Accepted a mystery',!!db.flags.mystery]];
}
export function tasteScores(){
  const s={};for(const k of Object.keys(MOODS))s[k]=0;
  for(const g of GAMES){const f=db.feedback[g.appid]||{},v=Math.min(g.hours,25)*.5+(f.love||0)*18+(f.play||0)*5+(db.favs.has(g.appid)?8:0)+(db.pins.has(g.appid)?5:0);if(v)for(const m of info(g).moods)if(m in s)s[m]+=v}
  return Object.entries(s).sort((a,b)=>b[1]-a[1]);
}
export const wrecks=()=>GAMES.filter(g=>statusOf(g)==='dropped'||(db.feedback[g.appid]?.skip||0)>=3);
export function raiseWreck(g){setStatus(g,'tried');if(db.feedback[g.appid])db.feedback[g.appid].skip=0;save('sbpFeedback',db.feedback);db.resurrections++;save('gpResurrections',db.resurrections)}
export const setFlag=k=>{db.flags[k]=true;save('gpFlags',db.flags)};

/* ---------- Where each game lives on the chart: the rarest thing it is, first ---------- */
export const REGIONS=[
  {id:'souls',name:'Cape Souls'},{id:'horror',name:'Dread Sound'},{id:'strategy',name:'Grand Strategy'},{id:'sandbox',name:'Sandbox Bank'},
  {id:'chill',name:'Chill Bay'},{id:'story',name:'Story Coast'},{id:'sweat',name:'Sweaty Straits'},{id:'brainoff',name:'Brain-Off Shoals'},
  {id:'explore',name:'Open World'},{id:'multi',name:'Crew Islands'},{id:'rest',name:'Unsorted Waters'}
];
const rawMoods=g=>{const m=new Set(g.m||[]);if((g.tags||[]).some(t=>/horror|zombie/i.test(t)))m.add('horror');return m};
export function regionOf(g){const m=rawMoods(g);return (REGIONS.find(r=>m.has(r.id))||REGIONS[REGIONS.length-1]).id}

/* ---------- Steam artwork. ART holds [cover, hero]: '' is the plain path, 0 is missing. ---------- */
const CDN='https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/';
const LONG={c:'library_capsule.jpg',p:'library_600x900.jpg',h:'library_hero.jpg'};
const path=(g,i,plain)=>{const a=ART[g.appid]?.[i];return a===0?null:a==null&&i===1?null:`${CDN}${g.appid}/${a?a.replace(/\/([cph])$/,(_,k)=>'/'+LONG[k]):plain}`};
export const capsule=g=>`${CDN}${g.appid}/${g.ch?g.ch+'/':''}capsule_231x87.jpg`;
export const header=g=>g.hh?`${CDN}${g.appid}/${g.hh}/${g.hf||'header'}.jpg`:g.noHdr?capsule(g):`${CDN}${g.appid}/header.jpg`;
export const poster=g=>path(g,0,'library_600x900.jpg');
export const hero=g=>path(g,1,'library_hero.jpg');
let about;/* Descriptions and screenshots load once, the first time something needs them. */
export const aboutGame=async g=>{about??=fetch('./about.json').then(r=>r.ok?r.json():{}).catch(()=>{about=null;return {}});const a=(await about)[g.appid]||{};return {text:a.d||'',shots:(a.shots||[]).map(s=>`${CDN}${g.appid}/${s}.600x338.jpg`),big:(a.shots||[]).map(s=>`${CDN}${g.appid}/${s}.1920x1080.jpg`)}};
