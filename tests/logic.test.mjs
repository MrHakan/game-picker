// Run with: node --test tests/*.mjs
// These use the frozen library in fixture.js. The checks of today's data are in data.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const store=new Map();
globalThis.window=globalThis;
globalThis.localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)};
(0,eval)(readFileSync(new URL('fixture.js',import.meta.url),'utf8'));
const core=await import('../js/core.js'),{parse}=await import('../js/ask.js');
const F=o=>({...core.DEFAULTS,terms:[],...o});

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
    ['kısa olmasın',{length:'long'},[]],
    ["something that doesn't take too long",{length:'weekend'},[]],
    ["won't take more than 10 hours",{length:'weekend'},[]],
    ["I haven't tried horror",{play:'unplayed',mood:'horror'},[]],
    ['I have 20 hours free this weekend',{time:'night'},[]],
    ['I have a free weekend',{time:'night'},[]],
    ['less than 10 hours tonight',{time:'180'},[]],
    ['finish a horror game in 3 hours',{mood:'horror',length:'evening'},[]],
    ['finish something in an evening',{length:'evening'},[]],
    ['finish something I started in one evening',{special:'finish',play:'under10',length:'evening'},[]],
    ['no more than a weekend',{length:'weekend'},[]],
    ['beat in two hours',{length:'evening'},[]],
    ['not too long, not too short',{length:'weekend'},[]],
    ['short but epic',{length:'evening'},[]],
    ['short roguelike runs',{time:'60'},['Rogue-like']],
    ['no long sessions',{time:'60'},[]],
    ['2 hours 30 minutes',{time:'180'},[]],
    ['big robots',{},['Robots']],
    ['uzun bir hikaye istemiyorum',{length:'weekend',mood:'story'},[]],
    ['100 saat sürmesin',{length:'weeks'},[]],
    ['2 saatlik bir vaktim var',{time:'180'},[]],
    ['en fazla 10 saatim var',{time:'night'},[]],
    ['bu gece uzun oynamak istiyorum',{time:'night'},[]],
    ['iki saatte biten oyun',{length:'evening'},[]],
    ['10 saatin altında biten',{length:'weekend'},[]],
    ['50+ saatlik oyun',{length:'long'},[]],
    ['1 saat 30 dakikam var',{time:'180'},[]],
    ['I have two and a half hours',{time:'180'},[]],
    ['a 2 hour gaming session with friends',{time:'180',company:'friends'},[]],
    ['5 hours alone tonight',{time:'night',company:'solo'},[]],
    ["doesn't take 40+ hours",{length:'weeks'},[]],
    ['looking for a 10 hour rpg',{length:'weekend'},['RPG']],
    ['with a 6 hour story',{length:'weekend',mood:'story'},[]],
    ["beat 'em up in an evening",{length:'evening'},["Beat 'em up"]],
    ['something I can finish over the weekend',{length:'weekend'},[]],
    ['something I can finish today',{length:'evening'},[]],
    ['korku ve uzun olmasın',{length:'weekend'},['!horror']],
    ['korku sevmem',{},['!horror']],
    ['uzun açık dünya oyunu istemiyorum',{length:'weekend'},['Open World']],
    ['2 saatten fazla oynamak istemiyorum',{time:'180'},[]],
    ['en az 2 saat oynamak istiyorum',{time:'180'},[]],
    ['on beş saatlik oyun',{length:'weeks'},[]],
    ['20 saat üstü rpg',{length:'long'},['RPG']],
    ['40 saat altı rpg',{length:'weeks'},['RPG']],
    ['arkadaşlarla 2 saatlik bir oturum',{company:'friends',time:'180'},[]]
  ];
  for(const [text,set,terms] of cases){const r=parse(text);assert.deepEqual(r.set,set,text);assert.deepEqual(r.terms.map(t=>t.type==='like'?'like':(t.not?'!':'')+t.id),terms,text);assert.deepEqual(r.unknown,[],text)}
  assert.deepEqual(parse('spicy horror').unknown,['spicy']);
  for(const t of ['longer than one evening','bir akşamda bitmeyen'])assert.deepEqual([parse(t).set,parse(t).unknown],[{},['longer than one evening']],t);
  const t0=Date.now();parse('finish a game in '+'1'.repeat(60));assert.ok(Date.now()-t0<500,'a run of digits does not freeze the page');
  assert.equal(parse("I don't know maybe horror").set.mood,'horror');
  assert.deepEqual(parse('like bridge constructor').terms,[]);
});
test('lengths: limits only let in games whose length is known',()=>{
  const fits=l=>core.pool(F({risk:'balanced',play:'all',rating:'0',length:l})),evening=fits('evening'),weekend=fits('weekend');
  assert.ok(evening.length>5&&weekend.length>evening.length);
  for(const g of evening){assert.ok(core.lengthOf(g).sure>0&&core.lengthOf(g).sure<=4.5&&!core.noEnd(g),g.name);assert.ok(weekend.includes(g),g.name)}
  for(const g of fits('long'))assert.ok(core.noEnd(g)||core.lengthOf(g).hours>=25,g.name);
  for(const name of ['Fallout','The Elder Scrolls III: Morrowind','Half-Life']){const g=core.GAMES.find(g=>g.name===name);assert.ok(g,name);assert.ok(!core.lengthFits(g,'evening'),`${name} is not over in an evening`)}
  for(const g of core.deck('nearly'))assert.ok(g.hours>=core.lengthOf(g).sure*.8&&g.hours<core.lengthOf(g).sure*1.3&&!['finished','dropped'].includes(core.statusOf(g)),g.name);
  for(const g of core.GAMES)assert.ok(!(core.lengthUnknown(g,'evening')&&core.lengthFits(g,'evening')),g.name);
});
test('co-op stories have an end, online worlds do not',()=>{
  const by=n=>core.GAMES.find(g=>g.name===n);
  for(const n of ['It Takes Two','A Way Out','Portal 2'])assert.ok(!core.noEnd(by(n)),n);
  assert.ok(core.noEnd(by('Team Fortress 2')));assert.ok(core.lengthFits(by('Team Fortress 2'),'long')&&!core.lengthFits(by('Team Fortress 2'),'weeks')&&!core.lengthUnknown(by('Team Fortress 2'),'weeks'));
  window.LENGTHS[440]=[72,0,9632,6,7,8];assert.ok(core.reasons(by('Team Fortress 2'),F()).includes('It has no end, and the typical player has 72 h in it.'));
});
test('a time to finish from IGDB replaces the typical playtime',()=>{
  const g=core.GAMES.find(g=>g.name==='Portal 2'),keep=window.LENGTHS[g.appid];
  window.LENGTHS[g.appid]=[8.3,0,7231,8.5,13.6,22];const l=core.lengthOf(g);
  assert.deepEqual([l.hours,l.sure,l.finish,l.all],[8.5,8.5,true,22]);assert.ok(core.reasons(g,F()).some(r=>/^The story takes about 8.5 h/.test(r)));assert.ok(core.lengthFits(g,'weekend')&&!core.lengthFits(g,'evening'));
  window.LENGTHS[g.appid]=[8.3,1,7231,0,13.6,22];assert.ok(core.reasons(g,F()).some(r=>/^A normal playthrough takes about 14 h/.test(r)));
  core.setStatus(g,'finished');assert.ok(!core.reasons(g,F()).some(r=>/through[.]/.test(r)));core.setStatus(g,'auto');
  window.LENGTHS[g.appid]=[0,0,7231];assert.equal(core.lengthOf(g).hours,0);assert.ok(!core.lengthFits(g,'weekend'));
  window.LENGTHS[g.appid]=keep;
});
test('every deck is made of games you can pick',()=>{
  for(const [id] of core.deckNames())for(const g of core.deck(id))assert.ok(g?.appid,id);
  assert.ok(core.deck('darlings').every(g=>core.criticScore(g)>=85));assert.ok(core.deck('couch').length<core.deck('coop').length+60);
});
test('a typed request only lasts until the next one, and at-sea mode keeps the company you asked for',()=>{
  core.db.settings.shipMode=true;for(const g of core.pool(F({company:'friends'})))assert.ok(core.info(g).moods.has('multi')&&!core.info(g).mpOnly,g.name);core.db.settings.shipMode=false;
  store.set('sbpTonight',JSON.stringify({...core.DEFAULTS,play:'unplayed',critics:'85',mood:'horror',typed:{play:'under5',critics:'0'},at:Date.now()-13*3600000}));
  const t=core.loadTonight();assert.deepEqual([t.play,t.critics,t.mood,t.typed],['under5','0','any',null]);store.delete('sbpTonight');
});
test('today’s game stays put and a second clock saves the first',()=>{
  const day=core.dailyGame();core.setStatus(core.GAMES.find(g=>g.hours<10&&g.rating>90&&g!==day),'finished');assert.equal(core.dailyGame(),day);
  const [a,b]=core.GAMES;core.startSession(a);assert.equal(core.startSession(a),null);assert.equal(core.startSession(b).name,a.name);assert.equal(core.db.sessions[0].appid,a.appid);assert.equal(core.activeSession().appid,b.appid);
  store.set('gpActiveSession',JSON.stringify({appid:a.appid,name:a.name,start:Date.now()-3*86400000}));const n=core.db.sessions.length;assert.equal(core.startSession(b).minutes,0);assert.equal(core.db.sessions.length,n);
});
