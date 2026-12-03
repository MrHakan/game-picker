const GAMES=window.GAMES||[];
for(const g of GAMES){g.wheelEligible=g.wheelEligible!==false;g.coop=!!g.coop;if(g.rating===undefined)g.rating=null}
const PROFILE=window.PROFILE||{};
const STATS=window.STATS||{count:GAMES.length,hours:GAMES.reduce((a,g)=>a+g.hours,0),unplayed:GAMES.filter(g=>!g.hours).length,under2:0};
const TIER_LABEL={must:'Must play',taste:'Your taste',try:'Try it',skip:'Probably skip',played:'Played enough'};
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const DAY=86400000;
const REDUCED_MOTION=matchMedia('(prefers-reduced-motion: reduce)');
const load=(k,f)=>{try{let v=JSON.parse(localStorage.getItem(k));return v??f}catch{return f}};
const save=(k,v)=>localStorage.setItem(k,JSON.stringify(v));
const state={
  tab:'must',angle:0,result:null,draft:[],spinning:false,
  favs:new Set(load('sbpFavs',[])),pins:new Set(load('sbpPins',[])),history:load('sbpHistory',[]),
  feedback:load('sbpFeedback',{}),statuses:load('sbpStatuses',{}),cooldowns:load('sbpCooldowns',{}),dodges:load('sbpDodges',{}),
  commitment:load('sbpCommitment',null),timeMode:'any',mood:'any'
};

/* Game knowledge: Steam tags from library.js, plus hand-picked name lists that always win. */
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
const LONGFORM=[...WORDS.strategy,...WORDS.story,...WORDS.explore,'path of exile','elder scrolls','fallout','divinity','baldur','dragon age','persona','final fantasy','mass effect','warhammer 40,000: rogue trader','kenshi'];
const QUICK=[...WORDS.brainoff,...WORDS.sweat,'portal','half-life','brawlhalla','stick fight','town of salem','left 4 dead','r.e.p.o.'];
const has=(name,list)=>{name=name.toLowerCase();return list.some(x=>name.includes(x))};
const META=new Map();
function meta(g){
  let cached=META.get(g.appid);if(cached)return cached;
  const n=g.name.toLowerCase(),tags=new Set(g.m||[]);
  for(const [tag,list] of Object.entries(WORDS)) if(has(n,list)) tags.add(tag);
  if(g.coop||g.mp===2) tags.add('multi');
  if(/simulator|truck|farming|builder|factory|planet|city|cities/.test(n)) tags.add('chill');
  if(/souls|elden|nioh|blasphem|remnant|hollow knight/.test(n)) tags.add('souls');
  const session=has(n,QUICK)?'quick':has(n,LONGFORM)?'long':(g.s||'medium');
  const archaeology=(g.hours<1?25:0)+(g.appid<600000?18:g.appid<1200000?8:0)+(g.rating>=85?6:0);
  const mpOnly=g.mp===2||has(n,WORDS.multi);
  cached={tags,session,archaeology,mpOnly};META.set(g.appid,cached);return cached;
}

/* Steam artwork */
const CDN='https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/';
function capsule(g){return `${CDN}${g.appid}/${g.ch?g.ch+'/':''}capsule_231x87.jpg`}
function img(g){return g.hh?`${CDN}${g.appid}/${g.hh}/${g.hf||'header'}.jpg`:g.noHdr?capsule(g):`${CDN}${g.appid}/header.jpg`}
function poster(g){return g.noLib?null:`${CDN}${g.appid}/library_600x900.jpg`}

function fmtHours(h){if(!h)return 'Unplayed';if(h<1)return `${Math.max(1,Math.round(h*60))}m`;return `${h.toFixed(h<10?1:0)}h`}
function fmtRating(r,d=1){return r==null?'No rating':`${r.toFixed(d)}%`}
function fmtPrice(p){return p==null?'':p===0?'Free':`$${p.toFixed(2)}`}
function esc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function baselineStatus(g){return g.hours===0?'unplayed':g.hours>=10?'playing':'tried'}
function getStatus(g){return state.statuses[g.appid]||baselineStatus(g)}
function isCooling(g){let until=state.cooldowns[g.appid]||0;if(until&&until<Date.now()){delete state.cooldowns[g.appid];save('sbpCooldowns',state.cooldowns);return false}return until>Date.now()}
function recentIds(){let n=+$('#recentProtection').value||0;return new Set(state.history.slice(0,n).map(x=>x.appid))}
function matchesPlay(g,v){return v==='all'||(v==='unplayed'&&g.hours===0)||(v==='under2'&&g.hours<2)||(v==='under5'&&g.hours<5)||(v==='under10'&&g.hours<10)}
function matchesTime(g){if(state.timeMode==='any')return true;let s=meta(g).session;if(state.timeMode==='30')return s==='quick';if(state.timeMode==='60')return s!=='long';if(state.timeMode==='180')return s!=='quick'||g.hours<10;return s==='long'||g.hours>=5}
function matchesMood(g){if(state.mood==='any')return true;return meta(g).tags.has(state.mood)}
function specialMatch(g){let m=$('#specialMode').value;if(m==='none')return true;if(m==='hidden')return g.hours<2&&(g.rating||0)>=88;if(m==='finish')return g.hours>=1&&g.hours<=10;if(m==='archaeology')return g.hours<1&&meta(g).archaeology>=25;return true}
function presetFilter(g){let p=$('#presetSelect').value;if(!p||p==='hidden')return true;if(p==='coop')return meta(g).tags.has('multi');return meta(g).tags.has(p)}
function currentPool(){
  const risk=$('#riskLevel').value,recent=recentIds(),min=+$('#ratingFilter').value||0,pf=$('#playFilter').value,tf=$('#tierFilter').value;
  const favOnly=$('#favoritesOnly').checked,pinOnly=$('#pinnedOnly').checked,multiOnly=$('#coopOnly').checked;
  return GAMES.filter(g=>{
    if(!g.wheelEligible||isCooling(g))return false;
    if(favOnly&&!state.favs.has(g.appid))return false;
    if(pinOnly&&!state.pins.has(g.appid))return false;
    if(multiOnly&&!meta(g).tags.has('multi'))return false;
    if(recent.has(g.appid))return false;
    if(risk==='chaos')return true;
    if(!matchesPlay(g,pf)||!matchesTime(g)||!matchesMood(g)||!specialMatch(g)||!presetFilter(g))return false;
    if(g.rating!=null&&g.rating<min)return false;
    if(tf!=='all'&&g.tier!==tf)return false;
    if(risk==='safe'&&((g.rating||0)<82||g.score<58))return false;
    return true;
  });
}
function behaviorDelta(g){let f=state.feedback[g.appid]||{};return (f.play||0)*8+(f.love||0)*22-(f.skip||0)*12-(f.notToday||0)*5}
function smartWeight(g){
  let risk=$('#riskLevel').value,base=Math.max(3,(g.score||50)-42),rating=(g.rating||70)-65,learn=behaviorDelta(g),w=base+rating*.35+learn;
  if(state.pins.has(g.appid))w+=18;if(state.favs.has(g.appid))w+=10;if((state.dodges[g.appid]||0)>=5)w+=12;
  if(risk==='safe')w+=(g.rating||0)*.18+g.score*.2;
  if(risk==='wildcard')w=Math.max(4,55-w)+(g.hours<2?15:0);
  if(risk==='chaos')w=1;
  if($('#specialMode').value==='archaeology')w+=meta(g).archaeology;
  return Math.max(1,w);
}
function shuffled(arr){let out=[...arr];for(let i=out.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[out[i],out[j]]=[out[j],out[i]]}return out}
function weightedSample(arr,n){if(!Number.isFinite(n)||n>=arr.length)return shuffled(arr);let useW=$('#weighted').checked,pool=[...arr],ws=pool.map(g=>useW?smartWeight(g):1),out=[];while(out.length<n&&pool.length){let total=ws.reduce((a,b)=>a+b,0),r=Math.random()*total,idx=0;for(;idx<pool.length;idx++){r-=ws[idx];if(r<=0)break}idx=Math.min(idx,pool.length-1);out.push(pool.splice(idx,1)[0]);ws.splice(idx,1)}return out}
function requestedWheelSize(len){let v=$('#wheelSize').value;return v==='all'?len:Math.min(len,+v)}
function wheelGames(){let pool=currentPool();return weightedSample(pool,requestedWheelSize(pool.length))}

/* The wheel */
let visibleWheel=[];
const ART_LIMIT=24,artCache=new Map();let paintQueued=false;
function themeVar(name){return getComputedStyle(document.body).getPropertyValue(name).trim()}
function themeColors(i){let t=$('#themeSelect').value;if(t==='bonfire')return [`hsl(${16+(i%5)*6} 62% ${17+(i%2)*7}%)`,'#2a1208'];if(t==='casino')return [i%2?'#14402c':'#6a1624','#0b0b07'];if(t==='retro')return [`hsl(${262+(i%6)*18} 62% ${20+(i%2)*9}%)`,'#09051a'];if(t==='steam')return [`hsl(${200+(i%6)*6} 42% ${17+(i%2)*6}%)`,'#08111a'];return [`hsl(${256+(i%5)*7} ${26+(i%3)*6}% ${15+(i%2)*6}%)`,'#0d0a16']}
function queuePaint(){if(paintQueued)return;paintQueued=true;requestAnimationFrame(()=>{paintQueued=false;paintWheel()})}
function artFor(g){
  const urls=[poster(g),img(g)].filter(Boolean);
  for(const url of urls){let im=artCache.get(url);if(!im){im=new Image();im.crossOrigin='anonymous';im.decoding='async';im.onload=queuePaint;im.onerror=()=>{im.failed=true;queuePaint()};im.src=url;artCache.set(url,im)}if(!im.failed)return im}
  return null;
}
function drawWheel(custom){visibleWheel=custom||wheelGames();paintWheel()}
function fitLabel(ctx,text,max){if(ctx.measureText(text).width<=max)return text;let s=text;while(s.length>3&&ctx.measureText(s+'…').width>max)s=s.slice(0,-1);return s.trimEnd()+'…'}
function paintWheel(){
  const c=$('#wheel'),ctx=c.getContext('2d'),W=c.width,cx=W/2,cy=W/2,R=W*.49,k=W/760;
  const ink=themeVar('--ink')||'#120f1d',bulb=themeVar('--bulb')||'#ffc247',paper=themeVar('--paper')||'#f4eedc';
  ctx.clearRect(0,0,W,W);
  if(!visibleWheel.length){ctx.fillStyle=themeColors(0)[0];ctx.beginPath();ctx.arc(cx,cy,R,0,Math.PI*2);ctx.fill();ctx.fillStyle=paper;ctx.textAlign='center';ctx.font=`800 ${34*k}px "Big Shoulders Display Variable",system-ui`;ctx.fillText('NO GAMES MATCH',cx,cy-150*k);ctx.font=`500 ${17*k}px "Instrument Sans Variable",system-ui`;ctx.fillText('Loosen a filter or turn off a modifier.',cx,cy-118*k);return}
  const n=visibleWheel.length,step=Math.PI*2/n,useArt=n<=ART_LIMIT,showLabels=n<=80;
  for(let i=0;i<n;i++){
    const g=visibleWheel[i],a0=-Math.PI/2+i*step,a1=a0+step,[fill,edge]=themeColors(i);
    ctx.save();ctx.beginPath();ctx.moveTo(cx,cy);ctx.arc(cx,cy,R,a0,a1);ctx.closePath();ctx.fillStyle=fill;ctx.fill();
    if(useArt){
      const im=artFor(g);
      if(im&&im.complete&&im.naturalWidth){
        ctx.clip();ctx.save();ctx.translate(cx,cy);ctx.rotate(a0+step/2+Math.PI/2);
        const tall=im.naturalHeight>im.naturalWidth,h=tall?R*1.04:R*.9,w=h*im.naturalWidth/im.naturalHeight;
        ctx.globalAlpha=.9;ctx.drawImage(im,-w/2,-R*1.02,w,h);ctx.restore();
        const shade=ctx.createRadialGradient(cx,cy,R*.12,cx,cy,R);shade.addColorStop(0,'rgba(8,6,14,.92)');shade.addColorStop(.45,'rgba(8,6,14,.55)');shade.addColorStop(.78,'rgba(8,6,14,.42)');shade.addColorStop(1,'rgba(8,6,14,.7)');ctx.fillStyle=shade;ctx.fillRect(0,0,W,W);
      }
    }
    ctx.restore();
    ctx.beginPath();ctx.moveTo(cx,cy);ctx.arc(cx,cy,R,a0,a1);ctx.closePath();ctx.strokeStyle=useArt?ink:edge;ctx.lineWidth=n>300?.4:n>150?.7:n>80?1:2.5*k;ctx.stroke();
  }
  if(showLabels){
    const size=n<=12?36:n<=20?30:n<=30?23:n<=50?16:12,max=R*(n<=30?.66:.74),rest=(state.angle%360)*Math.PI/180;
    ctx.font=`800 ${size*k}px "Big Shoulders Display Variable","Arial Narrow",system-ui`;ctx.textAlign='right';ctx.textBaseline='middle';
    for(let i=0;i<n;i++){
      const a=-Math.PI/2+i*step+step/2,flip=Math.cos(a+rest)<-.02;ctx.save();ctx.translate(cx,cy);ctx.rotate(flip?a+Math.PI:a);
      ctx.shadowColor='rgba(0,0,0,.85)';ctx.shadowBlur=useArt?10*k:0;ctx.fillStyle=paper;ctx.textAlign=flip?'left':'right';
      ctx.fillText(fitLabel(ctx,visibleWheel[i].name.toUpperCase(),max),flip?-(R-30*k):R-30*k,1);ctx.restore();
    }
  }
  if(n<=72){ctx.fillStyle=bulb;for(let i=0;i<n;i++){const a=-Math.PI/2+i*step;ctx.beginPath();ctx.arc(cx+Math.cos(a)*(R-12*k),cy+Math.sin(a)*(R-12*k),(n>40?3.5:5.5)*k,0,Math.PI*2);ctx.fill()}}
  ctx.beginPath();ctx.arc(cx,cy,R-1,0,Math.PI*2);ctx.strokeStyle=bulb;ctx.globalAlpha=.55;ctx.lineWidth=3*k;ctx.stroke();ctx.globalAlpha=1;
}
function buildBulbs(){const box=$('#bulbs');if(!box||box.children.length)return;const count=32;box.innerHTML=Array.from({length:count},(_,i)=>`<i style="--i:${i};--n:${count}"></i>`).join('')}

/* Sound */
let audioCtx,lastTick=0;
function tone(freq=440,d=.045,vol=.035,type='sine'){if(!$('#soundEnabled').checked)return;try{audioCtx=audioCtx||new (window.AudioContext||window.webkitAudioContext)();let o=audioCtx.createOscillator(),g=audioCtx.createGain();o.type=type;o.frequency.value=freq;g.gain.value=vol;o.connect(g);g.connect(audioCtx.destination);o.start();g.gain.exponentialRampToValueAtTime(.0001,audioCtx.currentTime+d);o.stop(audioCtx.currentTime+d)}catch{}}
function successSound(){tone(523,.09,.045,'triangle');setTimeout(()=>tone(659,.1,.045,'triangle'),80);setTimeout(()=>tone(784,.16,.05,'triangle'),165)}
/* Vibration: only on touch devices that support it, with its own toggle. */
const CAN_VIBRATE='vibrate' in navigator&&matchMedia('(pointer: coarse)').matches;
function buzz(pattern){if(!CAN_VIBRATE||!$('#hapticsEnabled').checked)return;try{navigator.vibrate(pattern)}catch{}}
function tick(now){if(now-lastTick<38)return;lastTick=now;tone(1250,.025,.012,'square');buzz(7);if(!REDUCED_MOTION.matches)$('#pointer').animate([{transform:'rotate(-22deg)'},{transform:'rotate(0deg)'}],{duration:140,easing:'cubic-bezier(.2,.8,.3,1)'})}
function weightedIndex(arr){if(!$('#weighted').checked||$('#riskLevel').value==='chaos')return Math.floor(Math.random()*arr.length);let ws=arr.map(smartWeight),t=ws.reduce((a,b)=>a+b,0),r=Math.random()*t;for(let i=0;i<ws.length;i++){r-=ws[i];if(r<=0)return i}return arr.length-1}
function controlsLocked(){return state.commitment&&state.commitment.until>Date.now()}
function setSpinControls(disabled){['#spin','#hubSpin','#randomize','#draftBtn','#coopSpin'].forEach(s=>$(s).disabled=disabled)}
function spin(customGames,opts={}){
  if(state.spinning||(controlsLocked()&&!opts.commitmentBypass))return;if(customGames)drawWheel(customGames);if(!visibleWheel.length)return;
  state.spinning=true;setSpinControls(true);$('#result').classList.remove('show');
  const marquee=$('#marquee');marquee.classList.remove('won');marquee.classList.add('spinning');
  let idx=weightedIndex(visibleWheel),n=visibleWheel.length,step=360/n,target=360-(idx*step+step/2),fast=REDUCED_MOTION.matches,extra=360*(fast?1:5+Math.floor(Math.random()*3)),start=state.angle,end=opts.dir<0?start-extra-(((start%360)-target+720)%360):start+extra+((target-(start%360)+360)%360),dur=fast?900:4400,t0=performance.now(),lastSlice=-1;
  const ease=t=>1-Math.pow(1-t,4);
  function frame(now){
    let p=Math.min(1,(now-t0)/dur);state.angle=start+(end-start)*ease(p);$('#wheel').style.transform=`rotate(${state.angle}deg)`;
    const slice=Math.floor((((360-state.angle%360)%360)+360)%360/step);if(slice!==lastSlice){lastSlice=slice;tick(now)}
    if(p<1)return requestAnimationFrame(frame);
    state.angle=end;state.spinning=false;paintWheel();marquee.classList.remove('spinning');marquee.classList.add('won');setTimeout(()=>marquee.classList.remove('won'),1800);
    choose(visibleWheel[idx],opts);if(!controlsLocked())setSpinControls(false);
  }
  requestAnimationFrame(frame);
}

/* Picks */
function flags(g){let out=[];if((state.dodges[g.appid]||0)>=5)out.push(['jail','In Game Jail']);if(state.pins.has(g.appid))out.push(['pin','Pinned']);if(state.favs.has(g.appid))out.push(['fav','Favorite']);if(getStatus(g)==='finished')out.push(['done','Finished']);return out}
function setArt(el,g,src){el.style.visibility='visible';el.onerror=()=>{if(el.src!==capsule(g))el.src=capsule(g);else el.style.visibility='hidden'};el.src=src||img(g)}
function choose(g,opts={}){
  state.result=g;setArt($('#resultImg'),g);$('#resultName').textContent=g.name;
  $('#resultMeta').innerHTML=[fmtHours(g.hours)+(g.hours?' played':''),fmtRating(g.rating,1)+(g.rating!=null?' SteamDB':''),TIER_LABEL[g.tier],fmtPrice(g.price)].filter(Boolean).map(x=>`<span>${esc(x)}</span>`).join('');
  $('#resultTags').innerHTML=(g.tags||[]).map(t=>`<li>${esc(t)}</li>`).join('')+`<li class="session">${meta(g).session} session</li>`;
  $('#resultFlags').innerHTML=flags(g).map(([k,v])=>`<span class="flag ${k}">${v}</span>`).join('');
  $('#result').classList.add('show');$('#statusSelect').value=getStatus(g);syncPinButton();
  state.history.unshift({appid:g.appid,name:g.name,at:new Date().toISOString()});state.history=state.history.slice(0,100);save('sbpHistory',state.history);renderHistory();
  if($('#noReroll').checked&&!opts.draft){state.commitment={appid:g.appid,name:g.name,until:Date.now()+30*60000};save('sbpCommitment',state.commitment);syncCommitment()}
  successSound();buzz([35,50,80]);showReveal(g,opts.draft?'Final draft pick':undefined);confetti();updateStats();renderJail();
}
function dodge(g){if(!g)return;state.dodges[g.appid]=(state.dodges[g.appid]||0)+1;save('sbpDodges',state.dodges);renderJail()}
function feedback(kind){let g=state.result;if(!g)return;let f=state.feedback[g.appid]||{play:0,love:0,skip:0,notToday:0};f[kind]=(f[kind]||0)+1;state.feedback[g.appid]=f;save('sbpFeedback',state.feedback);if(kind==='play')setStatus(g,'playing');if(kind==='love')setStatus(g,'finished');if(kind==='skip'){dodge(g);setStatus(g,'dropped')}if(kind==='notToday'){dodge(g);let days=+$('#cooldownDuration').value||7;state.cooldowns[g.appid]=Date.now()+days*DAY;save('sbpCooldowns',state.cooldowns);$('#resultMeta').insertAdjacentHTML('beforeend',`<span>Back in ${days}d</span>`);updateWheel()}renderList();updateStats()}
function setStatus(g,status){state.statuses[g.appid]=status;save('sbpStatuses',state.statuses);$('#statusSelect').value=status;renderProgress();renderList()}
const ICON_PIN='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 9V4h1a1 1 0 0 0 0-2H7a1 1 0 0 0 0 2h1v5a3 3 0 0 1-3 3v2h5.97v7l1 1 1-1v-7H19v-2a3 3 0 0 1-3-3z"/></svg>';
function syncPinButton(){const on=state.result&&state.pins.has(state.result.appid);$('#pinResult').innerHTML=ICON_PIN;$('#pinResult').classList.toggle('on',!!on);$('#pinResult').setAttribute('aria-pressed',on?'true':'false')}
function togglePin(g){if(!g)return;state.pins.has(g.appid)?state.pins.delete(g.appid):state.pins.add(g.appid);save('sbpPins',[...state.pins]);syncPinButton();renderList();updateWheel()}
function toggleFav(g){if(!g)return;state.favs.has(g.appid)?state.favs.delete(g.appid):state.favs.add(g.appid);save('sbpFavs',[...state.favs]);renderList();updateWheel()}

/* Library */
function trackedUnplayed(){return GAMES.filter(g=>g.hours===0&&getStatus(g)==='unplayed').length}
function renderProgress(){let left=trackedUnplayed(),done=Math.max(0,STATS.unplayed-left),pct=STATS.unplayed?done/STATS.unplayed*100:0;$('#sProgress').textContent=left.toLocaleString();$('#progressFill').style.width=`${pct}%`;$('#progressLabel').textContent=`${done} of ${STATS.unplayed} started`}
function tierCounts(){let o={all:GAMES.length,coop:0};for(const g of GAMES){o[g.tier]=(o[g.tier]||0)+1;if(g.coop)o.coop++}return o}
/* Co-op list: every co-op game whatever its tier or playtime, by mode (cm: o online, l couch, n LAN). */
const COOP_MODES=[['all','All co-op',()=>true],['online','Online',g=>(g.cm||'').includes('o')],['couch','Couch',g=>(g.cm||'').includes('l')]];
let coopMode='all';
const coopMatch=g=>g.coop&&COOP_MODES.find(m=>m[0]===coopMode)[2](g);
const coopBadges=g=>[['o','Online'],['l','Couch'],['n','LAN']].filter(([k])=>(g.cm||'').includes(k)).map(([,v])=>`<span class="mode">${v}</span>`).join('')||'<span class="mode">Co-op</span>';
function coopWheelPool(){return filteredList().arr.filter(g=>g.wheelEligible&&!isCooling(g))}
function renderCoopBar(){
  const on=state.tab==='coop';$('#coopBar').hidden=!on;if(!on)return;
  $('#coopModes').innerHTML=COOP_MODES.map(([k,label,test])=>{const n=GAMES.filter(g=>g.coop&&test(g)).length;return `<button type="button" class="${coopMode===k?'active':''}" aria-pressed="${coopMode===k}" data-coop-mode="${k}">${label}<small>${n}</small></button>`}).join('');
  const n=coopWheelPool().length;$('#coopSpin').disabled=!n||state.spinning||controlsLocked();$('#coopSpin').textContent=n>requestedWheelSize(n)?`Spin ${requestedWheelSize(n)} of ${n}`:`Spin these ${n}`;
}
function spinCoop(){
  if(state.spinning||controlsLocked())return;const pool=coopWheelPool();if(!pool.length)return;
  const wheel=weightedSample(pool,requestedWheelSize(pool.length));setSpinControls(true);$('#result').classList.remove('show');drawWheel(wheel);
  $('#poolText').innerHTML=`<b>${wheel.length}</b> co-op games on the wheel${wheel.length<pool.length?` · drawn from ${pool.length}`:''}`;
  $('#marquee').scrollIntoView({behavior:REDUCED_MOTION.matches?'auto':'smooth',block:'center'});
  setTimeout(()=>spin(wheel),REDUCED_MOTION.matches?0:500);
}
function renderTabs(){let c=tierCounts(),tabs=[['must','Must play'],['taste','Your taste'],['try','Try it'],['skip','Skip'],['played','Played enough'],['coop','Co-op'],['all','All']];$('#tabs').innerHTML=tabs.map(([k,v])=>`<button class="tab ${state.tab===k?'active':''}" type="button" role="tab" aria-selected="${state.tab===k}" data-tab="${k}">${v}<span>${c[k]||0}</span></button>`).join('')}
function filteredList(){
  let q=$('#search').value.trim().toLowerCase(),sort=$('#sortSelect').value,arr=GAMES.filter(g=>(state.tab==='all'||(state.tab==='coop'?coopMatch(g):g.tier===state.tab))&&(!q||g.name.toLowerCase().includes(q)));
  const w=new Map(arr.map(g=>[g.appid,smartWeight(g)]));
  const by={weight:(a,b)=>w.get(b.appid)-w.get(a.appid)||((b.rating||0)-(a.rating||0)),rating:(a,b)=>(b.rating??-1)-(a.rating??-1),hours:(a,b)=>b.hours-a.hours||a.name.localeCompare(b.name),name:(a,b)=>a.name.localeCompare(b.name)}[sort]||(()=>0);
  return {arr:arr.sort(by),w};
}
const PAGE=80;let listLimit=PAGE;
function resetListLimit(){listLimit=PAGE}
function renderList(){
  let {arr,w}=filteredList(),total=arr.length;arr=arr.slice(0,listLimit);
  $('#list').innerHTML=(arr.length?arr.map(g=>{let jailed=(state.dodges[g.appid]||0)>=5,cooling=isCooling(g),status=getStatus(g),pin=state.pins.has(g.appid),fav=state.favs.has(g.appid);
    return `<div class="game ${jailed?'jailed':''}"><img class="cover" loading="lazy" decoding="async" src="${capsule(g)}" alt="" onerror="this.style.visibility='hidden'"><div class="gmain"><div class="gtitle">${esc(g.name)}</div><div class="sub"><span class="badge ${g.tier}">${TIER_LABEL[g.tier]}</span><span>${status}</span>${jailed?'<span class="warn">jail</span>':''}${cooling?'<span class="warn">cooldown</span>':''}${state.tab==='coop'?coopBadges(g):(g.tags||[]).slice(0,2).map(t=>`<span class="tag">${esc(t)}</span>`).join('')}</div></div><div class="hours num">${fmtHours(g.hours)}</div><div class="rating num">${g.rating!=null?g.rating.toFixed(1)+'%':'—'}</div><div class="score num">${g.wheelEligible?Math.round(w.get(g.appid)):'—'}</div><div class="row-actions"><button class="pin ${pin?'on':''}" type="button" data-pin="${g.appid}" aria-pressed="${pin}" title="Pin" aria-label="Pin ${esc(g.name)}">${ICON_PIN}</button><button class="star ${fav?'on':''}" type="button" data-id="${g.appid}" aria-pressed="${fav}" title="Favorite" aria-label="Favorite ${esc(g.name)}">★</button></div></div>`}).join(''):`<div class="empty">No games here. Clear the search or pick another list.</div>`)+(total>arr.length?`<div class="list-more"><button class="btn" type="button" data-more>Show ${Math.min(PAGE,total-arr.length)} more · ${total-arr.length} left</button></div>`:'');
  renderCoopBar();
}
function renderHistory(){let h=state.history;$('#historyList').innerHTML=h.length?h.map(x=>`<div class="history-row"><span>${esc(x.name)}</span><small>${new Date(x.at).toLocaleString()}</small></div>`).join(''):'<div class="empty">No spins yet. The wheel is waiting.</div>'}
function renderJail(){let arr=GAMES.filter(g=>(state.dodges[g.appid]||0)>=5).sort((a,b)=>(state.dodges[b.appid]||0)-(state.dodges[a.appid]||0));$('#jailCount').textContent=arr.length;$('#jailBtn').classList.toggle('has-inmates',arr.length>0);$('#jailList').innerHTML=arr.length?arr.map(g=>`<div class="jail-row"><img src="${capsule(g)}" alt=""><div><b>${esc(g.name)}</b><small>${state.dodges[g.appid]} dodges</small></div><button class="btn" type="button" data-jail-spin="${g.appid}">Face it</button></div>`).join(''):`<div class="empty">Nobody is in jail. Reroll the same game five times and it lands here.</div>`}
function updateStats(){
  let pool=currentPool(),wc=requestedWheelSize(pool.length),all=$('#wheelSize').value==='all';
  $('#sGames').textContent=STATS.count.toLocaleString();$('#sHours').textContent=Math.round(STATS.hours).toLocaleString();$('#sPool').textContent=wc.toLocaleString();
  $('#poolText').innerHTML=pool.length?(all||wc===pool.length?`<b>${pool.length}</b> games match · all of them are on the wheel`:`<b>${pool.length}</b> games match · <b>${wc}</b> drawn for this wheel, weighted by your history`):'No games match. Loosen a filter.';
  renderProgress();renderDecisionSummary();renderMoodCounts();
}
function renderMoodCounts(){const saved=state.mood;for(const b of $$('#moodMode button')){const v=b.dataset.value;if(v==='any'){b.dataset.count='';continue}state.mood=v;const n=currentPool().length;b.dataset.count=n;let s=b.querySelector('small');if(!s){s=document.createElement('small');b.append(s)}s.textContent=n}state.mood=saved}
function updateWheel(){updateStats();drawWheel()}
function renderFineTuneChanged(){const v=id=>$('#'+id).value,c=id=>$('#'+id).checked;let n=[v('riskLevel')!=='balanced',v('specialMode')!=='none',v('energyLevel')!=='normal',v('deviceMode')!=='any',v('tierFilter')!=='all',v('presetSelect')!=='',v('recentProtection')!=='10',v('cooldownDuration')!=='7',c('favoritesOnly'),c('pinnedOnly'),c('coopOnly'),!c('weighted'),c('noReroll')].filter(Boolean).length+$$('.modifier-chip.active').length;$('#fineTuneChanged').textContent=n?`${n} changed`:''}
function renderDecisionSummary(){renderFineTuneChanged();let parts=[];if(state.timeMode!=='any')parts.push($(`#timeMode button[data-value="${state.timeMode}"]`).textContent);if(state.mood!=='any')parts.push($(`#moodMode button[data-value="${state.mood}"]`).firstChild.textContent);parts.push($('#riskLevel').selectedOptions[0].text);if($('#specialMode').value!=='none')parts.push($('#specialMode').selectedOptions[0].text);$('#decisionSummary').textContent=parts.join(' · ')}

function draft(){let pool=currentPool(),three=weightedSample(pool,3);if(three.length<2)return;state.draft=three;$('#draftGrid').innerHTML=three.map((g,i)=>`<div class="draft-game"><span class="draft-no">${i+1}</span><img src="${img(g)}" alt="" onerror="this.src='${capsule(g)}'"><h4>${esc(g.name)}</h4><small>${fmtHours(g.hours)} · ${g.rating!=null?g.rating.toFixed(1)+'%':'—'}</small></div>`).join('');openModal('draftModal')}

function applyPreset(v){if(!v)return;$('#specialMode').value='none';$('#coopOnly').checked=false;state.timeMode='any';state.mood='any';if(v==='souls'){state.mood='souls';$('#riskLevel').value='balanced';$('#ratingFilter').value=70}else if(v==='strategy'){state.mood='strategy';$('#riskLevel').value='balanced';$('#ratingFilter').value=75}else if(v==='medieval'){$('#riskLevel').value='balanced';$('#ratingFilter').value=70}else if(v==='sandbox'){state.mood='sandbox';$('#riskLevel').value='balanced'}else if(v==='story'){state.mood='story';state.timeMode='night'}else if(v==='coop'){state.mood='multi';$('#coopOnly').checked=true}else if(v==='hidden'){$('#specialMode').value='hidden';$('#ratingFilter').value=88;$('#playFilter').value='under2'}syncSegments();updateWheel()}

/* Overlays */
let lastFocus=null;
function openModal(id){lastFocus=document.activeElement;$('#'+id).classList.add('show');$('#'+id).querySelector('[data-close],button')?.focus()}
function closeModal(id){$('#'+id).classList.remove('show');lastFocus?.focus?.()}
let revealTimer;
function showReveal(g,kicker){$('#revealKicker').textContent=kicker||"Tonight's pick";setArt($('#revealImg'),g);$('#revealBackdrop').style.backgroundImage=`url("${poster(g)||img(g)}")`;$('#revealName').textContent=g.name;$('#revealMeta').textContent=`${fmtHours(g.hours)}${g.hours?' played':''} · ${g.rating!=null?g.rating.toFixed(1)+'% on SteamDB':'No rating'}`;$('#reveal').classList.add('show');clearTimeout(revealTimer);revealTimer=setTimeout(hideReveal,3400)}
// In the one-column layout the pick sits below the wheel, so bring it into view when the reveal closes.
const ONE_COLUMN=matchMedia('(max-width: 980px)');
function hideReveal(){const was=$('#reveal').classList.contains('show');$('#reveal').classList.remove('show');clearTimeout(revealTimer);if(was&&state.result&&ONE_COLUMN.matches)$('#result').scrollIntoView({behavior:REDUCED_MOTION.matches?'auto':'smooth',block:'start'})}
function confetti(){if(REDUCED_MOTION.matches)return;let c=$('#confettiCanvas'),ctx=c.getContext('2d'),dpr=devicePixelRatio||1;c.width=innerWidth*dpr;c.height=innerHeight*dpr;c.style.width=innerWidth+'px';c.style.height=innerHeight+'px';ctx.setTransform(dpr,0,0,dpr,0,0);const colors=[themeVar('--bulb'),themeVar('--signal'),themeVar('--hot'),themeVar('--paper')];let ps=Array.from({length:110},()=>({x:innerWidth/2+(Math.random()-.5)*220,y:innerHeight*.3,vx:(Math.random()-.5)*10,vy:-3-Math.random()*8,g:.17+Math.random()*.1,s:5+Math.random()*7,c:colors[Math.floor(Math.random()*colors.length)],r:Math.random()*6.28})),start=performance.now();function f(now){ctx.clearRect(0,0,innerWidth,innerHeight);ps.forEach(p=>{p.x+=p.vx;p.y+=p.vy;p.vy+=p.g;p.r+=.12;ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.r);ctx.fillStyle=p.c;ctx.fillRect(-p.s/2,-p.s/3,p.s,p.s*.66);ctx.restore()});if(now-start<2300)requestAnimationFrame(f);else ctx.clearRect(0,0,innerWidth,innerHeight)}requestAnimationFrame(f)}
function loadImage(url){return new Promise(res=>{const im=new Image();im.crossOrigin='anonymous';im.onload=()=>res(im);im.onerror=()=>res(null);im.src=url})}
async function shareResult(){
  let g=state.result;if(!g)return;let c=document.createElement('canvas');c.width=1200;c.height=630;let x=c.getContext('2d');
  const bulb=themeVar('--bulb'),ink=themeVar('--ink'),paper=themeVar('--paper'),dim=themeVar('--dim');
  x.fillStyle=ink;x.fillRect(0,0,1200,630);
  const art=await loadImage(img(g))||await loadImage(capsule(g));
  if(art){const h=630,w=h*art.width/art.height;x.globalAlpha=.38;x.drawImage(art,1200-w*.82,0,w,h);x.globalAlpha=1;const fade=x.createLinearGradient(0,0,1200,0);fade.addColorStop(.25,ink);fade.addColorStop(.75,'rgba(0,0,0,0)');x.fillStyle=fade;x.fillRect(0,0,1200,630)}
  x.fillStyle=bulb;for(let i=0;i<24;i++){x.beginPath();x.arc(40+i*48,26,6,0,7);x.fill();x.beginPath();x.arc(40+i*48,604,6,0,7);x.fill()}
  x.fillStyle=bulb;x.font='800 30px "Martian Mono Variable",monospace';x.fillText("TONIGHT'S PICK",70,120);
  x.fillStyle=paper;x.font='900 104px "Big Shoulders Display Variable","Arial Narrow",sans-serif';wrapText(x,g.name.toUpperCase(),70,240,900,100);
  x.fillStyle=dim;x.font='500 30px "Instrument Sans Variable",system-ui';x.fillText(`${fmtHours(g.hours)}${g.hours?' played':''}  ·  ${g.rating!=null?g.rating.toFixed(1)+'% SteamDB':'No rating'}  ·  ${TIER_LABEL[g.tier]}`,70,530);
  c.toBlob(async blob=>{if(!blob)return;let file=new File([blob],`game-picker-${g.appid}.png`,{type:'image/png'});if(navigator.canShare&&navigator.canShare({files:[file]})){try{await navigator.share({files:[file],title:`Tonight: ${g.name}`});return}catch{}}let a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)},'image/png');
}
function wrapText(ctx,text,x,y,maxWidth,lineHeight){let words=text.split(' '),line='',lines=[];for(let w of words){let test=line+w+' ';if(ctx.measureText(test).width>maxWidth&&line){lines.push(line);line=w+' '}else line=test}lines.push(line);lines.slice(0,3).forEach((l,i)=>ctx.fillText(l.trim(),x,y+i*lineHeight))}
function syncCommitment(){if(state.commitment&&state.commitment.until<=Date.now()){state.commitment=null;localStorage.removeItem('sbpCommitment')}let active=controlsLocked();$('#commitmentBar').classList.toggle('show',!!active);if(active){let sec=Math.ceil((state.commitment.until-Date.now())/1000),m=Math.floor(sec/60),s=sec%60;$('#commitmentText').textContent=`${state.commitment.name} · ${m}:${String(s).padStart(2,'0')} left`;setSpinControls(true);$('#reroll').disabled=true}else{$('#reroll').disabled=false;if(!state.spinning)setSpinControls(false)}}
setInterval(syncCommitment,1000);
function syncSegments(){$$('#timeMode button').forEach(b=>{const on=b.dataset.value===state.timeMode;b.classList.toggle('active',on);b.setAttribute('aria-pressed',on)});$$('#moodMode button').forEach(b=>{const on=b.dataset.value===state.mood;b.classList.toggle('active',on);b.setAttribute('aria-pressed',on)})}
function resetDecision(){state.timeMode='any';state.mood='any';$('#riskLevel').value='balanced';$('#specialMode').value='none';$('#recentProtection').value='10';$('#presetSelect').value='';$('#playFilter').value='under2';$('#ratingFilter').value='80';$('#tierFilter').value='all';$('#wheelSize').value='20';$('#favoritesOnly').checked=false;$('#pinnedOnly').checked=false;$('#coopOnly').checked=false;syncSegments();updateWheel()}
function applyTheme(t){if(![...$('#themeSelect').options].some(o=>o.value===t))t='marquee';$('#themeSelect').value=t;document.body.dataset.theme=t;save('sbpTheme',t);const mc=document.querySelector('meta[name="theme-color"]');if(mc)mc.content=themeVar('--ink')||'#120f1d';paintWheel()}
function renderProfile(){const p=PROFILE,bits=[p.name||'mrhakan'];if(p.level)bits.push(`Steam level ${p.level}`);if(p.years)bits.push(`${p.years} years on Steam`);if(p.updated)bits.push(`updated ${new Date(p.updated+'T12:00:00').toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'})}`);$('#profileLine').textContent=bits.join(' · ');$('#search').placeholder=`Search ${GAMES.length.toLocaleString()} games`;if(p.steamid)$('#footNote').textContent=`Library snapshot from SteamDB for SteamID64 ${p.steamid}. Favorites, history and progress stay in this browser.`}

/* Events */
$$('#timeMode button').forEach(b=>b.onclick=()=>{state.timeMode=b.dataset.value;syncSegments();updateWheel()});$$('#moodMode button').forEach(b=>b.onclick=()=>{state.mood=b.dataset.value;syncSegments();updateWheel()});
['playFilter','ratingFilter','tierFilter','wheelSize','favoritesOnly','pinnedOnly','coopOnly','weighted','riskLevel','specialMode','recentProtection'].forEach(id=>$('#'+id).addEventListener('change',updateWheel));
$('#ratingFilter').addEventListener('input',updateWheel);$('#themeSelect').onchange=()=>applyTheme($('#themeSelect').value);$('#presetSelect').onchange=()=>{applyPreset($('#presetSelect').value);renderFineTuneChanged()};['cooldownDuration','noReroll'].forEach(id=>$('#'+id).addEventListener('change',renderFineTuneChanged));$('#search').addEventListener('input',()=>{resetListLimit();renderList()});$('#sortSelect').addEventListener('change',()=>{resetListLimit();renderList()});
$('#spin').onclick=()=>spin();$('#hubSpin').onclick=()=>spin();$('#randomize').onclick=()=>{if(controlsLocked()||state.spinning)return;$('#result').classList.remove('show');drawWheel();updateStats()};$('#reroll').onclick=()=>{if(controlsLocked()||state.spinning)return;dodge(state.result);drawWheel();spin()};$('#draftBtn').onclick=draft;$('#pinnedWheelBtn').onclick=()=>{$('#pinnedOnly').checked=!$('#pinnedOnly').checked;updateWheel()};
$('#finalSpin').onclick=()=>{if(!state.draft.length)return;closeModal('draftModal');drawWheel(state.draft);spin(state.draft,{draft:true})};
$('#openSteam').onclick=()=>state.result&&window.open(`https://store.steampowered.com/app/${state.result.appid}/`,'_blank','noopener');$('#pinResult').onclick=()=>togglePin(state.result);$('#shareResult').onclick=shareResult;$('#statusSelect').onchange=()=>state.result&&setStatus(state.result,$('#statusSelect').value);$$('[data-feedback]').forEach(b=>b.onclick=()=>feedback(b.dataset.feedback));
$('#tabs').addEventListener('click',e=>{const b=e.target.closest('[data-tab]');if(!b)return;state.tab=b.dataset.tab;resetListLimit();renderTabs();renderList()});
$('#coopModes').addEventListener('click',e=>{const b=e.target.closest('[data-coop-mode]');if(!b)return;coopMode=b.dataset.coopMode;resetListLimit();renderList()});$('#coopSpin').onclick=spinCoop;
$('#list').addEventListener('click',e=>{if(e.target.closest('[data-more]')){listLimit+=PAGE;renderList();return}const pin=e.target.closest('[data-pin]'),star=e.target.closest('.star[data-id]');if(pin)togglePin(GAMES.find(g=>g.appid===+pin.dataset.pin));else if(star)toggleFav(GAMES.find(g=>g.appid===+star.dataset.id))});
$('#jailList').addEventListener('click',e=>{const b=e.target.closest('[data-jail-spin]');if(!b)return;let g=GAMES.find(x=>x.appid===+b.dataset.jailSpin);closeModal('jailModal');drawWheel([g]);spin([g])});
$('#resetBtn').onclick=()=>{$('#search').value='';state.tab='must';resetDecision();renderTabs();renderList()};$('#historyBtn').onclick=()=>openModal('historyModal');$('#jailBtn').onclick=()=>{renderJail();openModal('jailModal')};$$('[data-close]').forEach(b=>b.onclick=()=>closeModal(b.dataset.close));$$('.modal').forEach(m=>m.onclick=e=>{if(e.target===m)closeModal(m.id)});$('#clearHistory').onclick=()=>{if(!confirm('Clear the whole spin history?'))return;state.history=[];save('sbpHistory',[]);renderHistory();updateWheel()};$('#revealClose').onclick=hideReveal;$('#reveal').onclick=e=>{if(e.target.id==='revealBackdrop'||e.target.id==='reveal')hideReveal()};
$('#fineTune').open=load('sbpFineTune',false);$('#fineTune').addEventListener('toggle',()=>save('sbpFineTune',$('#fineTune').open));
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){hideReveal();$$('.modal.show').forEach(m=>closeModal(m.id));return}
  if(['INPUT','SELECT','TEXTAREA','BUTTON','SUMMARY','A'].includes(document.activeElement.tagName)||e.ctrlKey||e.metaKey||e.altKey)return;
  if(e.code==='Space'){e.preventDefault();spin()}else if(e.key.toLowerCase()==='r')$('#randomize').click();else if(e.key.toLowerCase()==='f'&&state.result)toggleFav(state.result);
});

/* Swipe or drag the wheel: it follows the finger, and a quick flick spins it in that direction.
   touch-action: pan-y on the marquee leaves vertical swipes to the page scroll. */
(function wheelGesture(){
  const m=$('#marquee');let drag=null;
  const angleAt=e=>{const r=m.getBoundingClientRect();return Math.atan2(e.clientY-(r.top+r.height/2),e.clientX-(r.left+r.width/2))*180/Math.PI};
  m.addEventListener('pointerdown',e=>{
    if(e.button!==0||state.spinning||controlsLocked()||e.target.closest('button')||!visibleWheel.length)return;
    drag={id:e.pointerId,base:state.angle,last:angleAt(e),total:0,moved:false,samples:[{t:e.timeStamp,a:0}]};
  });
  m.addEventListener('pointermove',e=>{
    if(!drag||e.pointerId!==drag.id||state.spinning)return;
    let a=angleAt(e),d=a-drag.last;if(d>180)d-=360;else if(d<-180)d+=360;drag.last=a;drag.total+=d;
    if(!drag.moved){if(Math.abs(drag.total)<3)return;drag.moved=true;try{m.setPointerCapture(e.pointerId)}catch{}m.classList.add('dragging')}
    state.angle=drag.base+drag.total;$('#wheel').style.transform=`rotate(${state.angle}deg)`;
    drag.samples.push({t:e.timeStamp,a:drag.total});while(drag.samples.length>2&&e.timeStamp-drag.samples[0].t>100)drag.samples.shift();
  });
  const release=e=>{
    if(!drag||e.pointerId!==drag.id)return;const d=drag;drag=null;m.classList.remove('dragging');if(!d.moved)return;
    const s=d.samples,f=s[0],l=s[s.length-1],v=l.t>f.t?(l.a-f.a)/(l.t-f.t):0; // degrees per millisecond
    if(e.type==='pointerup'&&Math.abs(v)>=.25)spin(undefined,{dir:Math.sign(v)});else paintWheel();
  };
  m.addEventListener('pointerup',release);m.addEventListener('pointercancel',release);
})();
if(CAN_VIBRATE){$('#hapticsToggle').hidden=false;$('#hapticsEnabled').checked=load('sbpHaptics',true);$('#hapticsEnabled').addEventListener('change',()=>save('sbpHaptics',$('#hapticsEnabled').checked))}

buildBulbs();applyTheme(load('sbpTheme','marquee'));renderProfile();renderTabs();renderList();renderHistory();renderJail();syncSegments();syncCommitment();syncPinButton();updateWheel();
document.fonts?.ready.then(paintWheel);
