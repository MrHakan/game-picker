// Offline support. App files: network first (so library updates show up at once), cache as fallback.
// Steam artwork: cache first, always fetched with CORS so the wheel canvas can draw it.
const CACHE='game-picker-v4';
const ART='game-picker-art-v1';
const ART_LIMIT=600;
const CORE=[
  './','./index.html','./styles.css','./app.js','./meta-features.js','./library.js',
  './manifest.webmanifest','./icon.svg',
  './fonts/big-shoulders-display-latin-wght-normal.woff2','./fonts/big-shoulders-display-latin-ext-wght-normal.woff2',
  './fonts/instrument-sans-latin-standard-normal.woff2','./fonts/instrument-sans-latin-ext-standard-normal.woff2',
  './fonts/martian-mono-latin-standard-normal.woff2','./fonts/martian-mono-latin-ext-standard-normal.woff2'
];
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(CORE)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>![CACHE,ART].includes(k)).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});

function timeout(ms){return new Promise((_,reject)=>setTimeout(()=>reject(new Error('timeout')),ms))}
async function networkFirst(req){
  const cache=await caches.open(CACHE);
  try{
    const res=await Promise.race([fetch(req),timeout(5000)]);
    if(res&&res.ok)cache.put(req,res.clone());
    return res;
  }catch{
    return (await cache.match(req,{ignoreSearch:true}))||(req.mode==='navigate'&&await cache.match('./index.html'))||Response.error();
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
