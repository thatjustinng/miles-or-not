// Lets the calculator open without a connection after one online visit.
// Online, the page always comes from the network, so visitors get the newest version.
const PREFIX='miles-or-not-',CACHE=PREFIX+'v1';
const PAGE=new URL('./',location).href;
const FONTS='https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Inter:wght@400;600;700&display=swap';
const WAIT=3000; // on a very slow connection, use the saved page after this long

const isFont=url=>/^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(url);

async function saveFonts(cache){
  const res=await fetch(FONTS);
  if(!res.ok)return;
  const css=await res.clone().text();
  await cache.put(FONTS,res);
  const files=[...css.matchAll(/\/\* latin \*\/[^}]*?url\((https:[^)]+)\)/g)].map(m=>m[1]);
  await cache.addAll([...new Set(files)]);
}

addEventListener('install',e=>e.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  await cache.addAll([PAGE,'favicon.svg?v=2'].map(url=>new Request(url,{cache:'reload'})));
  // Without the fonts the page still works in the device's own font
  await saveFonts(cache).catch(()=>{});
  await skipWaiting();
})()));

addEventListener('activate',e=>e.waitUntil((async()=>{
  // Other projects share this web address, so clear only this site's old copies
  for(const key of await caches.keys())if(key.startsWith(PREFIX)&&key!==CACHE)await caches.delete(key);
  await clients.claim();
})()));

async function page(e){
  const cache=await caches.open(CACHE);
  const fresh=fetch(PAGE,{cache:'no-cache'}).then(async res=>{
    if(!res.ok)throw new Error(res.status);
    await cache.put(PAGE,res.clone());
    return res;
  });
  e.waitUntil(fresh.catch(()=>{}));
  const saved=await cache.match(PAGE);
  if(!saved)return fresh;
  return Promise.race([fresh.catch(()=>saved),new Promise(done=>setTimeout(done,WAIT,saved))]);
}

// Fonts and the icon rarely change, so use the saved copy first
async function savedFirst(request){
  const cache=await caches.open(CACHE);
  const saved=await cache.match(request,{ignoreVary:true});
  if(saved)return saved;
  const res=await fetch(request);
  if(res.ok)await cache.put(request,res.clone());
  return res;
}

addEventListener('fetch',e=>{
  const {request}=e,url=request.url.split(/[?#]/)[0];
  if(request.method!=='GET')return;
  if(request.mode==='navigate'){
    if(url===PAGE||url===PAGE+'index.html')e.respondWith(page(e));
  }else if(isFont(url)||url===PAGE+'favicon.svg')e.respondWith(savedFirst(request));
});
