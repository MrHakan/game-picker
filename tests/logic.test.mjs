// Run with: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const store=new Map();
globalThis.window=globalThis;
globalThis.localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)};
for(const f of ['library.js','tags.js','critics.js','lengths.js'])(0,eval)(readFileSync(new URL('../'+f,import.meta.url),'utf8'));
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
    ["short co-op horror, nothing I've played",{length:'evening',company:'friends',mood:'horror',play:'unplayed'},[]],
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
    ['something short, under 5 hours',{length:'evening'},[]],
    ['20+ hour rpg',{length:'long'},['RPG']],
    ['critics 85+',{critics:'85'},[]],
    ['kısa korku oyunu',{length:'evening',mood:'horror'},[]],
    ['Terraria gibi, yorgunum',{energy:'dead'},['like']],
    ['korku olmasın, zombili',{},['!horror','Zombies']],
    ['arkadaşlarla yarım saat komik bir şey',{company:'friends',time:'30'},['Funny']],
    ['korku oyunu olmasın',{},['!horror']],
    ['korku oyunu istemiyorum',{},['!horror']],
    ['korku ve zombi olmasın',{},['!horror','!Zombies']],
    ['bana Terraria gibi bir oyun öner',{},['like']],
    ['açık dünya',{},['Open World']],
    ['at least 90 minutes',{time:'180'},[]],
    ['85+ on metacritic',{critics:'85'},[]],
    ['something I can finish in one evening',{length:'evening'},[]],
    ['a story I can beat in 10 hours',{mood:'story',length:'weekend'},[]],
    ['a weekend game',{length:'weekend'},[]],
    ['a 6 hour game',{length:'weekend'},[]],
    ['short sessions',{time:'60'},[]],
    ['under 3 hours',{time:'180'},[]],
    ['nothing too long',{length:'weekend'},[]],
    ['long rpg',{length:'long'},['RPG']],
    ['I have the whole weekend',{time:'night'},[]],
    ['finish something I started',{special:'finish',play:'under10'},[]],
    ['takes 60 hours',{length:'long'},[]],
    ['over 40 hours',{length:'long'},[]],
    ['no more than 10 hours',{length:'weekend'},[]],
    ['less than 10 hours long',{length:'weekend'},[]],
    ['finish a story in a weekend',{mood:'story',length:'weekend'},[]],
    ['bu akşam ne oynasam',{},[]],
    ['bir akşamda biten korku oyunu',{length:'evening',mood:'horror'},[]],
    ['10 saatte biten hikayeli oyun',{length:'weekend',mood:'story'},[]],
    ['5 saatten kısa bir şey',{length:'evening'},[]],
    ['8 saatlik oyun',{length:'weekend'},[]],
    ['iki saatim var',{time:'180'},[]],
    ['2 saatlik vaktim var',{time:'180'},[]],
    ['hafta sonu için bir oyun',{length:'weekend'},[]],
    ['uzun olmasın',{length:'weekend'},[]],
    ['uzun soluklu strateji',{length:'long',mood:'strategy'},[]],
    ['under 3 hours long',{length:'evening'},[]],
    ['an hour long',{length:'evening'},[]],
    ['2 hour session',{time:'180'},[]],
    ['I have less than 5 hours',{time:'180'},[]],
    ["I've got 12 hours",{time:'night'},[]],
    ['over 2 hours',{time:'180'},[]],
    ['20 hours or more',{length:'long'},[]],
    ['20h+',{length:'long'},[]],
    ['longer than a weekend',{length:'long'},[]],
    ['up to 10 hours',{length:'weekend'},[]],
    ['a 10 hour rpg',{length:'weekend'},['RPG']],
    ['finish something I started, 1 hour',{special:'finish',play:'under10',time:'60'},[]],
    ['finish a game I started in 2020',{special:'finish',play:'under10'},[]],
    ['games with under 2 hours played',{play:'under2'},[]],
    ['played less than 10 hours',{play:'under10'},[]],
    ['nothing over 20 hours',{length:'weeks'},[]],
    ['short on time',{time:'60'},[]],
    ['no quick time events',{},['!Quick-Time Events']],
    ['not a big fan of horror',{},['!horror']],
    ['a big open world',{},['Open World']],
    ['uzun soluklu olmasın',{length:'weekend'},[]],
    ['çok uzun sürmesin',{length:'weekend'},[]],
    ['10 saatten fazla sürmesin',{length:'weekend'},[]],
    ['en az 20 saat',{length:'long'},[]],
    ['en fazla 10 saat',{length:'weekend'},[]],
    ['20 saat süren rpg',{length:'weeks'},['RPG']],
    ['12 saatim var',{time:'night'},[]],
    ['3 saat vaktim var',{time:'180'},[]],
    ['2 saatten az oynadığım oyunlar',{play:'under2'},[]],
    ['bu akşam biter mi',{length:'evening'},[]],
    ['kısa olmasın',{length:'long'},[]]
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
test('lengths: limits only let in games whose length is known',()=>{
  const fits=l=>core.pool(F({risk:'balanced',play:'all',rating:'0',length:l})),evening=fits('evening'),weekend=fits('weekend');
  assert.ok(evening.length>=30,`${evening.length} games for an evening`);assert.ok(weekend.length>evening.length);
  for(const g of evening){assert.ok(core.lengthOf(g).sure>0&&core.lengthOf(g).sure<=4.5&&!core.noEnd(g),g.name);assert.ok(weekend.includes(g),g.name)}
  for(const g of fits('long'))assert.ok(core.noEnd(g)||core.lengthOf(g).hours>=25,g.name);
  for(const name of ['Fallout','The Elder Scrolls III: Morrowind','Half-Life']){const g=core.GAMES.find(g=>g.name===name);assert.ok(g,name);assert.ok(!core.lengthFits(g,'evening'),`${name} is not over in an evening`)}
  for(const g of core.deck('nearly'))assert.ok(g.hours>=core.lengthOf(g).sure*.6&&g.hours<core.lengthOf(g).sure*1.25&&!['finished','dropped'].includes(core.statusOf(g)),g.name);
  for(const g of core.GAMES){const l=core.lengthOf(g);if(l)assert.ok(l.hours>=0&&l.hours<5000&&(!l.hltb||Number.isInteger(l.hltb)),g.name)}
});
test('a time to finish from IGDB replaces the typical playtime',()=>{
  const g=core.GAMES.find(g=>g.name==='Portal 2'),keep=window.LENGTHS[g.appid];
  window.LENGTHS[g.appid]=[8.3,0,7231,8.5,13.6,22];const l=core.lengthOf(g);
  assert.deepEqual([l.hours,l.sure,l.finish,l.all],[8.5,8.5,true,22]);assert.ok(core.reasons(g,F()).some(r=>/^The story takes about 8.5 h/.test(r)));assert.ok(core.lengthFits(g,'weekend')&&!core.lengthFits(g,'evening'));
  window.LENGTHS[g.appid]=[0,0,7231];assert.equal(core.lengthOf(g).hours,0);assert.ok(!core.lengthFits(g,'weekend'));
  window.LENGTHS[g.appid]=keep;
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
