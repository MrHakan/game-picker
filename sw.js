// Offline support. App files: network first (so library updates show up at once), cache as fallback.
// Steam artwork: cache first, always fetched with CORS so the canvas toys can draw it.
const CACHE='game-picker-v6';
const ART='game-picker-art-v1';
const ART_LIMIT=2600; // room for every cover, plus the pictures seen on game pages
const CORE=[
  './','./index.html','./styles.css','./library.js','./tags.js','./critics.js','./lengths.js','./about.json',
  './js/main.js','./js/core.js','./js/ask.js','./js/ui.js','./js/sfx.js','./js/tonight.js','./js/sheet.js','./js/home.js','./js/press.js','./js/views.js','./js/chart.js',
  './js/toys/index.js','./js/toys/wheel.js','./js/toys/swipe.js','./js/toys/knockout.js','./js/toys/pack.js','./js/toys/slots.js','./js/toys/claw.js','./js/toys/drop.js','./js/toys/mind.js','./js/toys/duel.js','./js/toys/blur.js','./js/toys/sea.js','./js/toys/hourglass.js',
  './manifest.webmanifest','./icon.svg',
  './fonts/commissioner-latin.woff2','./fonts/commissioner-latin-ext.woff2','./fonts/commissioner-flair-latin.woff2','./fonts/commissioner-flair-latin-ext.woff2'
];
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(CORE.map(url=>new Request(url,{cache:'reload'})))).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>![CACHE,ART].includes(k)).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});

function timeout(ms){return new Promise((_,reject)=>setTimeout(()=>reject(new Error('timeout')),ms))}
async function networkFirst(req){
  const cache=await caches.open(CACHE);
  try{
    const res=await Promise.race([fetch(req,{cache:'no-cache'}),timeout(5000)]); // always ask the server, so a deploy never mixes old and new files
    if(res&&res.ok)cache.put(req,res.clone());
    return res;
  }catch{
    return (await cache.match(req))||(await cache.match(req,{ignoreSearch:true}))||(req.mode==='navigate'&&await cache.match('./index.html'))||Response.error();
  }
}
async function trim(cache){
  const keys=await cache.keys();
  if(keys.length>ART_LIMIT)await Promise.all(keys.slice(0,keys.length-ART_LIMIT).map(k=>cache.delete(k)));
}
async function artwork(req){
  const cache=await caches.open(ART);
  const cached=await cache.match(req.url);
  if(cached)return cached;
  try{
    const res=await fetch(req.url,{mode:'cors',credentials:'omit'});
    if(res.ok){await cache.put(req.url,res.clone());trim(cache)}
    return res;
  }catch{
    try{return await fetch(req)}catch{return new Response('',{status:504,statusText:'Offline'})}
  }
}
self.addEventListener('fetch',event=>{
  const req=event.request;
  if(req.method!=='GET')return;
  const url=new URL(req.url);
  if(url.origin===location.origin){event.respondWith(networkFirst(req));return}
  if(url.hostname.endsWith('steamstatic.com'))event.respondWith(artwork(req));
});
