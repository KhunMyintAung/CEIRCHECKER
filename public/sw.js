const version='ceir-public-v20'
const shell=['/tax-chat.mjs','/ask.css','/ask.mjs','/icons/messages-square.svg','/icons/send.svg','/','/style.css','/app.mjs','/pricing.mjs','/report.mjs','/install.mjs','/phone.svg','/mahar-shwe.png','/mahar-shwe-logo.png','/mahar-mark.png','/400.woff2','/700.woff2','/icons/info.svg','/icons/search.svg','/icons/shield-user.svg','/icons/list-filter.svg','/icons/download.svg','/icons/moon.svg','/icons/sun.svg','/icons/file-up.svg','/manifest.webmanifest','/icon-180.png','/icon-192.png','/icon-512.png']
self.addEventListener('install',e=>e.waitUntil(caches.open(version).then(c=>c.addAll(shell)).then(()=>self.skipWaiting())))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const name of await caches.keys())if(name.startsWith('ceir-public-')&&name!==version)await caches.delete(name)
 await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
 const url=new URL(e.request.url)
 if(e.request.method!=='GET'||url.origin!==location.origin||!shell.includes(url.pathname))return
 e.respondWith((async()=>{
 const cache=await caches.open(version)
 const old=await cache.match(url.pathname)
 if(old&&url.pathname!=='/')return old
 try{return await fetch(e.request)}catch{return old||Response.error()}
 })())
})
