// Run with: node --test tests/*.mjs
// Checks of today's data. The daily refresh runs these before it saves anything, so they name no game and count nothing exactly.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const store=new Map();
globalThis.window=globalThis;
globalThis.localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)};
for(const f of ['library.js','tags.js','critics.js','lengths.js'])(0,eval)(readFileSync(new URL('../'+f,import.meta.url),'utf8'));
const core=await import('../js/core.js');
const F=o=>({...core.DEFAULTS,terms:[],...o});

test('library data is complete',()=>{
  assert.ok(core.GAMES.length>100);
  for(const g of core.GAMES)assert.ok(g.appid&&g.name&&typeof g.hours==='number'&&core.TIERS[g.tier],g.name);
});
test('reasons are sentences',()=>{for(const g of core.GAMES)for(const s of core.reasons(g,F()))assert.match(s,/^[A-Z].*[.]$/,s)});
test('critics: no IGN, sane scores, honest averages',()=>{
  assert.ok(!core.OUTLETS.some(o=>/\bIGN\b/i.test(o)));let n=0,full=0;
  for(const g of core.GAMES){const c=core.criticsOf(g);if(!c)continue;if(c.c!=null)n++;
    for(const [o,text,v] of c.s||[]){assert.ok(core.OUTLETS[o]&&text&&v>=0&&v<=100,g.name)}
    if(c.c!=null)assert.ok(c.c>0&&c.c<=100,g.name);
    if((c.s||[]).length>=3&&!(c.of&&(c.mc||c.oc))){full++;assert.ok(Math.abs(c.c-c.s.reduce((a,x)=>a+x[2],0)/c.s.length)<=.51,g.name)}}
  assert.ok(n>300&&full>200,`${n} scores, ${full} from three or more outlets`);
  for(const g of core.pool(F({critics:'80'})))assert.ok(core.criticScore(g)>=80);
});
test('art paths are complete',()=>{for(const g of core.GAMES){const p=core.poster(g);assert.ok(p===null||/^https:.*[.](jpg|png)$/.test(p),g.name)}});
test('nothing false is said about how much you played',()=>{
  for(const g of core.deck('darlings'))assert.equal(g.hours,0,g.name);
  for(const g of core.GAMES.filter(g=>g.hours>=1&&g.hours<2))assert.match(core.reasons(g,F()).join(' '),new RegExp(g.hours.toFixed(1).replace('.','[.]')),g.name);
  for(const g of core.GAMES)if(core.info(g).steam.has('Difficult'))assert.ok(!core.reasons(g,F({energy:'dead'})).some(r=>/not ask much/.test(r)),g.name);
});
test('lengths are plausible',()=>{
  let n=0;for(const g of core.GAMES){const l=core.lengthOf(g);if(!l)continue;if(l.sure)n++;assert.ok(l.hours>=0&&l.hours<20000&&l.sure>=0&&Number.isInteger(l.hltb)&&l.hltb>=0,g.name)}
  assert.ok(n>30,`only ${n} games with a known length`);
});
test('decks and odds work with today’s library',()=>{
  for(const [id] of core.deckNames())for(const g of core.deck(id))assert.ok(g?.appid,id);
  for(const g of core.GAMES){const w=core.weigh(g,F());assert.ok(w.total>=1&&Number.isFinite(w.total),g.name)}
  assert.ok(core.accountYears()>0&&!Number.isNaN(new Date(core.PROFILE.updated).getTime()));
});
