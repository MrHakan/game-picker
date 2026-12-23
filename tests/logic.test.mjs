// Run with: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const store=new Map();
globalThis.window=globalThis;
globalThis.localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)};
for(const f of ['library.js','tags.js','critics.js'])(0,eval)(readFileSync(new URL('../'+f,import.meta.url),'utf8'));
const core=await import('../js/core.js'),{parse}=await import('../js/ask.js');
const F=o=>({...core.DEFAULTS,terms:[],...o});

test('library data is complete',()=>{
  assert.ok(core.GAMES.length>100);
  for(const g of core.GAMES)assert.ok(g.appid&&g.name&&typeof g.hours==='number'&&core.TIERS[g.tier],g.name);
});
test('the pool respects its rules',()=>{
  for(const g of core.pool(F({play:'unplayed',rating:'90',mood:'souls'}))){assert.equal(g.hours,0);assert.ok(g.rating==null||g.rating>=90);assert.ok(core.info(g).moods.has('souls'))}
  assert.ok(core.pool(F({risk:'chaos'})).length>core.pool(F()).length);
});
test('odds always add up and explain themselves',()=>{
  for(const F1 of [F(),F({risk:'safe'}),F({risk:'wildcard',energy:'dead',device:'handheld'}),F({special:'archaeology',energy:'locked',device:'kbm'})])
    for(const g of core.GAMES){const w=core.weigh(g,F1);assert.ok(w.total>=1&&Number.isFinite(w.total));assert.equal(w.total,Math.max(1,w.rows.reduce((a,r)=>a+r[1],0)))}
  const list=core.draw(core.pool(F()),20,F()),c=core.choose(list,F());
  assert.equal(new Set(list).size,20);assert.ok(list.includes(c.game)&&c.chance>0&&c.chance<=1);
});
test('an empty chart comes with a way out',()=>{
  const f=F({mood:'souls',time:'30',play:'unplayed',rating:'95',company:'friends'});
  if(!core.pool(f).length)for(const [key,n] of core.relaxations(f)){const f2=structuredClone(f);core.relax(key,f2);assert.equal(core.pool(f2).length,n,key)}
});
test('reasons are sentences',()=>{for(const g of core.GAMES)for(const s of core.reasons(g,F()))assert.match(s,/^[A-Z].*[.]$/,s)});
test('typed requests become filters',()=>{
  const cases=[
    ["short co-op horror, nothing I've played",{time:'60',company:'friends',mood:'horror',play:'unplayed'},[]],
    ['something like hollow knight',{},['like']],
    ['I have two hours and want a good story',{time:'180',mood:'story'},[]],
    ['turn-based, no fantasy, rated 85+',{rating:'85'},['Turn-Based','!Fantasy']],
    ["I'm exhausted, something chill on the steam deck",{energy:'dead',mood:'chill',device:'handheld'},[]],
    ['cyberpunk fps but not multiplayer',{company:'solo'},['Cyberpunk','FPS']],
    ['pirates',{},['Pirates']],
    ['critically acclaimed strategy',{critics:'85',mood:'strategy'},[]],
    ['30 minutes, roguelite',{time:'30'},['Rogue-lite']],
    ["I don't want horror",{},['!horror']],
    ['no horror with friends',{company:'friends'},['!horror']],
    ['no first person shooters',{},['!First-Person','!Shooter']],
    ['I feel like survival',{},['Survival']],
    ['I would like a story game',{mood:'story'},[]],
    ['deck-building roguelike',{},['Deckbuilding','Rogue-like']],
    ['long day',{energy:'dead'},[]],
    ['something short, under 5 hours',{time:'60'},[]],
    ['20+ hour rpg',{time:'night'},['RPG']],
    ['critics 85+',{critics:'85'},[]],
    ['kısa korku oyunu',{time:'60',mood:'horror'},[]],
    ['Terraria gibi, yorgunum',{energy:'dead'},['like']],
    ['korku olmasın, zombili',{},['!horror','Zombies']],
    ['arkadaşlarla yarım saat komik bir şey',{company:'friends',time:'30'},['Funny']],
    ['korku oyunu olmasın',{},['!horror']],
    ['korku oyunu istemiyorum',{},['!horror']],
    ['korku ve zombi olmasın',{},['!horror','!Zombies']],
    ['bana Terraria gibi bir oyun öner',{},['like']],
    ['açık dünya',{},['Open World']],
    ['at least 90 minutes',{time:'180'},[]],
    ['85+ on metacritic',{critics:'85'},[]]
  ];
  for(const [text,set,terms] of cases){const r=parse(text);assert.deepEqual(r.set,set,text);assert.deepEqual(r.terms.map(t=>t.type==='like'?'like':(t.not?'!':'')+t.id),terms,text);assert.deepEqual(r.unknown,[],text)}
  assert.deepEqual(parse('spicy horror').unknown,['spicy']);
  assert.equal(parse("I don't know maybe horror").set.mood,'horror');
  assert.deepEqual(parse('like bridge constructor').terms,[]);
});
test('critics: no IGN, sane scores, honest averages',()=>{
  assert.ok(!core.OUTLETS.some(o=>/\bIGN\b/i.test(o)));let n=0,full=0;
  for(const g of core.GAMES){const c=core.criticsOf(g);if(!c)continue;if(c.c!=null)n++;
    for(const [o,text,v] of c.s||[]){assert.ok(core.OUTLETS[o]&&text&&v>=0&&v<=100,g.name)}
    if(c.c!=null)assert.ok(c.c>0&&c.c<=100,g.name);
    if((c.s||[]).length>=3&&!(c.of&&(c.mc||c.oc))){full++;assert.ok(Math.abs(c.c-c.s.reduce((a,x)=>a+x[2],0)/c.s.length)<=.51,g.name)}}
  assert.ok(n>500&&full>300,`${n} scores, ${full} from three or more outlets`);
  for(const g of core.pool(F({critics:'80'})))assert.ok(core.criticScore(g)>=80);
});
test('every deck is made of games you can pick',()=>{
  for(const [id] of core.deckNames())for(const g of core.deck(id))assert.ok(g?.appid,id);
  assert.ok(core.deck('darlings').every(g=>core.criticScore(g)>=85));assert.ok(core.deck('couch').length<core.deck('coop').length+60);
});
test('art paths are complete',()=>{for(const g of core.GAMES){const p=core.poster(g);assert.ok(p===null||/^https:.*[.](jpg|png)$/.test(p),g.name)}});
test('a typed request only lasts until the next one, and at-sea mode keeps the company you asked for',()=>{
  core.db.settings.shipMode=true;for(const g of core.pool(F({company:'friends'})))assert.ok(core.info(g).moods.has('multi')&&!core.info(g).mpOnly,g.name);core.db.settings.shipMode=false;
  store.set('sbpTonight',JSON.stringify({...core.DEFAULTS,play:'unplayed',critics:'85',mood:'horror',typed:{play:'under5',critics:'0'},at:Date.now()-13*3600000}));
  const t=core.loadTonight();assert.deepEqual([t.play,t.critics,t.mood,t.typed],['under5','0','any',null]);store.delete('sbpTonight');
});
test('nothing false is said about how much you played',()=>{
  for(const g of core.deck('darlings'))assert.equal(g.hours,0,g.name);
  for(const g of core.GAMES.filter(g=>g.hours>=1&&g.hours<2))assert.match(core.reasons(g,F()).join(' '),new RegExp(g.hours.toFixed(1).replace('.','[.]')),g.name);
  for(const g of core.GAMES)if(core.info(g).steam.has('Difficult'))assert.ok(!core.reasons(g,F({energy:'dead'})).some(r=>/not ask much/.test(r)),g.name);
});
test('today’s game stays put and a second clock saves the first',()=>{
  const day=core.dailyGame();core.setStatus(core.GAMES.find(g=>g.hours<10&&g.rating>90&&g!==day),'finished');assert.equal(core.dailyGame(),day);
  const [a,b]=core.GAMES;core.startSession(a);assert.equal(core.startSession(a),null);assert.equal(core.startSession(b).name,a.name);assert.equal(core.db.sessions[0].appid,a.appid);assert.equal(core.activeSession().appid,b.appid);
  store.set('gpActiveSession',JSON.stringify({appid:a.appid,name:a.name,start:Date.now()-3*86400000}));const n=core.db.sessions.length;assert.equal(core.startSession(b).minutes,0);assert.equal(core.db.sessions.length,n);
});
