// Estimate prices from Zest Mobile Shop's public CEIR reference (zestmobileshop.com/tools/ceir-tax).
// These are estimates only — a price is confirmed only when Admin enters it in CEIR Checker.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
const BASE='https://zestmobileshop.com'
const CACHE_FILE='private/estimates-cache.json'
const TTL=60*60*1000
let cache=null,pending=null
try{cache=JSON.parse(readFileSync(CACHE_FILE,'utf8'))}catch{}

export function parseReference(js){
 const rows=[]
 for(const m of js.matchAll(/\{brand:"([^"]+)",model:"([^"]+)",amount:(\d+)\}/g))
  rows.push({brand:m[1],model:m[2],amount:Number(m[3])})
 return rows
}
const key=(brand,model)=>(brand+' '+model).toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
export function mergeEstimates(reference,community,managed){
 const map=new Map()
 for(const rows of [reference,community,managed])
  for(const r of rows||[]){
   if(!r||typeof r.brand!=='string'||typeof r.model!=='string'||!Number.isFinite(r.amount)||r.amount<=0)continue
   map.set(key(r.brand,r.model),{brand:r.brand,model:r.model,amount:r.amount})
  }
 return [...map.values()]
}
async function trpc(proc){
 const input=encodeURIComponent(JSON.stringify({'0':{json:null,meta:{values:['undefined']}}}))
 const res=await fetch(`${BASE}/api/trpc/${proc}?batch=1&input=${input}`,{signal:AbortSignal.timeout(10000)})
 if(!res.ok)throw Error(proc+' '+res.status)
 const data=await res.json()
 return data[0].result.data.json
}
async function referenceRates(){
 const html=await (await fetch(BASE+'/tools/ceir-tax',{signal:AbortSignal.timeout(10000)})).text()
 const index=html.match(/\/assets\/index-[\w-]+\.js/)?.[0]
 if(!index)throw Error('index chunk not found')
 const indexJs=await (await fetch(BASE+index,{signal:AbortSignal.timeout(10000)})).text()
 const chunk=indexJs.match(/ceirRateMerge-[\w-]+\.js/)?.[0]
 if(!chunk)throw Error('reference chunk not found')
 const js=await (await fetch(BASE+'/assets/'+chunk,{signal:AbortSignal.timeout(10000)})).text()
 return parseReference(js)
}
async function refresh(){
 const [reference,community,managed]=await Promise.all([
  referenceRates().catch(()=>[]),
  trpc('ceirRates.listApprovedCommunity').catch(()=>[]),
  trpc('ceirRates.listManagedPublic').catch(()=>[])
 ])
 const rows=mergeEstimates(reference,community,managed)
 if(!rows.length)throw Error('no estimate rows')
 cache={rows,at:Date.now()}
 try{mkdirSync('private',{recursive:true});writeFileSync(CACHE_FILE,JSON.stringify(cache))}catch{}
 return rows
}
export async function estimatePrices(){
 if(cache?.rows?.length){
  if(Date.now()-cache.at>=TTL&&!pending)pending=refresh().catch(()=>cache.rows).finally(()=>pending=null)
  return cache.rows
 }
 if(!pending)pending=refresh().catch(()=>[]).finally(()=>pending=null)
 return pending
}
