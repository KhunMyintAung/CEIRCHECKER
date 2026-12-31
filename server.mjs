import {quickRoutes} from './quick.mjs'
import {settingsStore} from './pos.mjs'
import {estimatePrices} from './estimates.mjs'
import {customerPrice,fullModel,privateNumber} from './public/pricing.mjs'
import {createServer} from 'node:http'
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs'
import {randomBytes} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
mkdirSync('private',{recursive:true})
const secret='private/admin.txt'
if(!process.env.ADMIN_PASSWORD&&!existsSync(secret)) writeFileSync(secret,randomBytes(15).toString('base64url'),{flag:'wx'})
const password=process.env.ADMIN_PASSWORD||readFileSync(secret,'utf8').trim()
if(!password)throw Error('Admin password required')
const db=new DatabaseSync(process.env.TEST_DB||'private/records.sqlite')
db.exec('CREATE TABLE IF NOT EXISTS records(id TEXT PRIMARY KEY,brand TEXT,model TEXT,imei TEXT,price INTEGER,paid INTEGER,date TEXT)')
db.exec('CREATE TABLE IF NOT EXISTS visits(at TEXT,ip TEXT,ua TEXT)')
for(const c of ['model','os','screen','lang','tz','standalone'])if(!db.prepare('PRAGMA table_info(visits)').all().some(x=>x.name===c))db.exec('ALTER TABLE visits ADD COLUMN '+c+' TEXT')
const logVisit=db.prepare('INSERT INTO visits(at,ip,ua,model,os,screen,lang,tz,standalone) VALUES(?,?,?,?,?,?,?,?,?)')
function deviceOf(ua){return /Android/i.test(ua)?'Android':/iPhone|iPad/i.test(ua)?'iPhone/iPad':/Windows/i.test(ua)?'Windows':/Macintosh/i.test(ua)?'Mac':/bot|crawler|spider/i.test(ua)?'Bot':'Other'}
function browserOf(ua){const m=ua.match(/(Edg|Chrome|Firefox|Version)\/([\d.]+)/);const name=/Edg\//.test(ua)?'Edge':/Firefox/.test(ua)?'Firefox':/Chrome/.test(ua)?'Chrome':/Safari/.test(ua)?'Safari':'Other';return m?name+' '+m[2].split('.')[0]:name}
function modelOf(ua){
 const a=ua.match(/Android [\d.]+;\s*([^;)]+?)(?:\s+Build\/|;|\))/i)
 if(a&&!/^K$/i.test(a[1].trim()))return a[1].trim()
 if(/iPhone/i.test(ua))return 'iPhone'
 if(/iPad/i.test(ua))return 'iPad'
 if(/Windows/i.test(ua))return 'Windows PC'
 if(/Macintosh/i.test(ua))return 'Mac'
 return ''
}
const MODEL_NAMES={'22111317G':'Redmi Note 12 5G (Global)','22111317PG':'Redmi Note 12 5G (Global)','22101316G':'Redmi Note 12 Pro 5G','22101316C':'Redmi Note 12 Pro 5G','ALI-NX1':'Honor X9b','ANY-NX1':'Honor X7b','CLK-NX1':'Honor X8b','ELI-NX9':'Honor Magic6 Pro','BVL-N49':'Honor Magic V2','RMO-NX1':'Honor 200','REA-NX9':'Honor 200 Pro'}
db.exec('CREATE TABLE IF NOT EXISTS model_names(code TEXT PRIMARY KEY,name TEXT)')
const modelCache=new Map(db.prepare('SELECT code,name FROM model_names').all().map(r=>[r.code,r.name]))
function friendlyModel(m){return MODEL_NAMES[m]||modelCache.get(m)||m}
const aiStore=settingsStore(db,password)
async function lookupModelName(code){
 if(!code||MODEL_NAMES[code]||modelCache.has(code)||!/^[A-Za-z0-9-]{4,30}$/.test(code))return
 modelCache.set(code,code) // avoid repeat calls while pending/failed
 try{
  const config=aiStore.get()
  if(!config?.key||!config?.model)return
  const res=await fetch('https://openrouter.ai/api/v1/chat/completions',{method:'POST',
   headers:{Authorization:'Bearer '+config.key,'Content-Type':'application/json'},
   body:JSON.stringify({model:config.model,temperature:0,max_tokens:40,messages:[
    {role:'system',content:'You identify Android phone model codes. Reply with ONLY the retail phone name (brand + model + variant), e.g. "Redmi Note 12 5G (Global)". If unknown, reply UNKNOWN.'},
    {role:'user',content:'Phone model code: '+code}]})})
  const data=await res.json()
  const name=String(data.choices?.[0]?.message?.content||'').trim().slice(0,80)
  if(name&&name!=='UNKNOWN'&&/[a-z]/i.test(name)){
   modelCache.set(code,name)
   db.prepare('INSERT OR REPLACE INTO model_names VALUES(?,?)').run(code,name)
  }
 }catch{}
}
async function lookupTac(tac){
 const key='tac:'+tac
 if(modelCache.has(key))return modelCache.get(key)
 try{
  const config=aiStore.get()
  if(!config?.key||!config?.model)return ''
  const res=await fetch('https://openrouter.ai/api/v1/chat/completions',{method:'POST',
   headers:{Authorization:'Bearer '+config.key,'Content-Type':'application/json'},
   body:JSON.stringify({model:config.model,temperature:0,max_tokens:40,messages:[
    {role:'system',content:'You identify phone models from IMEI TAC codes (first 8 digits of IMEI). Reply with ONLY the retail phone name (brand + model), e.g. "Oppo A3x". If unknown, reply UNKNOWN.'},
    {role:'user',content:'IMEI TAC code: '+tac}]})})
  const data=await res.json()
  const name=String(data.choices?.[0]?.message?.content||'').trim().slice(0,80)
  if(name&&name!=='UNKNOWN'&&/[a-z]/i.test(name)){
   modelCache.set(key,name)
   db.prepare('INSERT OR REPLACE INTO model_names VALUES(?,?)').run(key,name)
   return name
  }
 }catch{}
 return ''
}
function osOf(ua){
 const a=ua.match(/Android ([\d.]+)/i);if(a)return 'Android '+a[1]
 const i=ua.match(/OS ([\d_]+) like Mac/i);if(i)return 'iOS '+i[1].replaceAll('_','.')
 if(/Windows NT 10/i.test(ua))return 'Windows 10/11'
 const m=ua.match(/Mac OS X ([\d_]+)/i);if(m)return 'macOS '+m[1].replaceAll('_','.')
 return ''
}
if(!db.prepare('PRAGMA table_info(records)').all().some(c=>c.name==='mode')){
 db.exec("ALTER TABLE records ADD COLUMN mode TEXT NOT NULL DEFAULT 'direct'")
 // The only paid record before this migration was the original CEIR import.
 db.exec("UPDATE records SET mode='pdf' WHERE paid=1")
}
function publicPrices(){
 const latest=new Map()
 for(const r of db.prepare('SELECT brand,model,price,mode FROM records WHERE model NOT LIKE '%Unknown%' ORDER BY date DESC,rowid DESC').all()){
 const model=fullModel(r.brand,r.model), key=model.toLowerCase()
 if(!latest.has(key)&&!privateNumber(model))latest.set(key,{brand:model.split(' ')[0],model,price:customerPrice(r.price,r.mode),confirmed:true})
 }
 return [...latest.values()]
}
const quick=quickRoutes(db,password,publicPrices,estimateList)
const modelKey=m=>m.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
const BRANDS={oppo:'OPPO',vivo:'vivo',iphone:'iPhone',iqoo:'iQOO',oneplus:'OnePlus',samsung:'Samsung',redmi:'Redmi',xiaomi:'Xiaomi',tecno:'Tecno',infinix:'Infinix',honor:'Honor',huawei:'Huawei',google:'Google',realme:'Realme',itel:'Itel'}
async function estimateList(){
 const seen=new Set()
 for(const r of publicPrices()){
  const k=modelKey(r.model);seen.add(k)
  const words=k.split(' ')
  if(words.length>1)seen.add(words.slice(1).join(' ')) // "apple iphone 13" also covers "iphone 13"
 }
 return (await estimatePrices())
  .map(r=>{const model=fullModel(r.brand,r.model);return{brand:BRANDS[r.brand.toLowerCase()]||model.split(' ')[0],model,price:Math.ceil((r.amount+30000)/1000)*1000,confirmed:false}})
  .filter(r=>{const k=modelKey(r.model);const w=k.split(' ');return !seen.has(k)&&!(w.length>1&&seen.has(w.slice(1).join(' ')))&&!privateNumber(r.model)})
}
db.exec('CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,expires INTEGER)')
const SESSION_MS=90*24*60*60*1000
const sessions={
 get(k){return db.prepare('SELECT expires FROM sessions WHERE token=?').get(k)?.expires},
 set(k,v){db.prepare('INSERT OR REPLACE INTO sessions VALUES(?,?)').run(k,v)},
 delete(k){db.prepare('DELETE FROM sessions WHERE token=?').run(k)},
 prune(){db.prepare('DELETE FROM sessions WHERE expires<=?').run(Date.now())}
}
const find=id=>db.prepare('SELECT * FROM records WHERE id=?').get(id)
const put=db.prepare('INSERT OR REPLACE INTO records VALUES(?,?,?,?,?,?,?,?)')
const port=Number(process.env.PORT||3031)
const domain='ceir.maharshwe.shop'
const files={'/tax-chat.mjs':'public/tax-chat.mjs','/ask.mjs':'public/ask.mjs','/ask.css':'public/ask.css','/sw.js':'public/sw.js','/manifest.webmanifest':'public/manifest.webmanifest','/install.mjs':'public/install.mjs','/mahar-shwe.png':'public/mahar-shwe.png','/mahar-shwe-logo.png':'public/mahar-shwe-logo.png','/mahar-mark.png':'public/mahar-mark.png','/pricing.mjs':'public/pricing.mjs','/':'public/index.html','/app.mjs':'public/app.mjs','/report.mjs':'public/report.mjs','/style.css':'public/style.css','/phone.svg':'public/phone.svg'}
for(const n of [180,192,512])files['/icon-'+n+'.png']='public/icon-'+n+'.png'
const types={js:'text/javascript',webmanifest:'application/manifest+json',png:'image/png',html:'text/html',css:'text/css',mjs:'text/javascript',svg:'image/svg+xml',woff2:'font/woff2',pfb:'application/octet-stream'}
let attempts=[]
createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store')
 res.setHeader('Content-Security-Policy',"default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'")
 function send(data,status=200){res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(data))}
 try{
 const path=new URL(req.url,'http://localhost').pathname
 const remote=req.headers.host===domain
 if(remote&&req.headers['x-forwarded-proto']!=='https'){
 res.writeHead(308,{Location:'https://'+domain+'/'});return res.end()
 }
 if(remote&&req.method==='POST'&&req.headers.origin!=='https://'+domain)return send('Forbidden',403)
 if(![domain,'localhost:'+port,'127.0.0.1:'+port].includes(req.headers.host))return send('Invalid host',403)
 if(req.method==='GET'){
 let file=files[path]
 if(path==='/sw.js')res.setHeader('Service-Worker-Allowed','/')
 if(/^\/icons\/[\w-]+\.svg$/.test(path))file='node_modules/lucide-static'+path
 if(/^\/(pdf|pdf\.worker)\.mjs$/.test(path))file='node_modules/pdfjs-dist/legacy/build'+path
 if(/^\/standard_fonts\/[\w-]+\.pfb$/.test(path))file='node_modules/pdfjs-dist'+path
 if(/^\/[47]00\.woff2$/.test(path))file='node_modules/@fontsource/noto-sans-myanmar/files/noto-sans-myanmar-myanmar-'+path.slice(1,4)+'-normal.woff2'
 if(file&&typeof file==='string'){
 const bytes=readFileSync(file)
 res.setHeader('Content-Type',types[file.split('.').pop()]);return res.end(bytes)
 }
 if(path==='/prices')return send(publicPrices())
 if(path==='/estimates')return send(await estimateList())
 return send('Not found',404)
 }
 if(req.method!=='POST'||req.headers['content-type']!=='application/json')return send('Invalid request',400)
 let body=''
 req.setEncoding('utf8')
 for await(const chunk of req){body+=chunk;if(body.length>4096)return send('Too large',413)}
 const data=JSON.parse(body)
 const token=req.headers.cookie?.match(/(?:^|; )session=(\w+)/)?.[1]
 if(path==='/ask')return quick(path,data,remote?req.headers['cf-connecting-ip']:req.socket.remoteAddress,send)
 if(path==='/imei'){
  const imei=String(data.imei||'').replace(/\D/g,'')
  if(!/^\d{15}$/.test(imei))return send({model:''})
  const own=db.prepare('SELECT id,brand,model FROM records WHERE imei LIKE ?').get('%'+imei+'%')
  if(own&&!/unknown/i.test(own.model))return send({model:fullModel(own.brand,own.model),source:'record'})
  const model=await lookupTac(imei.slice(0,8))
  if(model&&own)db.prepare('UPDATE records SET brand=?,model=? WHERE id=?').run(model.split(' ')[0],model,own.id)
  return send({model,source:'ai'})
 }
 if(path==='/visit'){
  const ua=String(req.headers['user-agent']||'').slice(0,300)
  const clean=v=>String(v||'').slice(0,80)
  const ip=String(req.headers['cf-connecting-ip']||req.socket.remoteAddress||'')
  const recent=db.prepare('SELECT at FROM visits WHERE ip=? AND ua=? ORDER BY rowid DESC LIMIT 1').get(ip,ua)
  if(!recent||Date.now()-new Date(recent.at).getTime()>60000)
   try{logVisit.run(new Date().toISOString(),ip,ua,clean(data.model)||modelOf(ua),clean(data.os)||osOf(ua),clean(data.screen),clean(data.lang),clean(data.tz),data.standalone?'App':'Browser')}catch{}
  lookupModelName(clean(data.model)||modelOf(ua))
  return send(true)
 }
 if(path==='/login'){
 attempts=attempts.filter(t=>Date.now()-t<60000)
 if(attempts.length>=8)return send('တစ်မိနစ်ကြာမှ ထပ်စမ်းပါ။',429)
 if(data.password!==password){attempts.push(Date.now());return send('စကားဝှက် မှားနေပါတယ်။',401)}
 const key=randomBytes(32).toString('hex')
 sessions.prune()
 sessions.set(key,Date.now()+SESSION_MS)
 res.setHeader('Set-Cookie','session='+key+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=7776000'+(remote?'; Secure':''))
 return send(true)
 }
 if(!(sessions.get(token)>Date.now()))return send('Admin အဖြစ် ဝင်ပါ။',401)
 if(['/quick/status','/quick/categories','/quick/connect','/quick/disconnect'].includes(path))return quick(path,data,null,send)
 if(path==='/logout'){sessions.delete(token);return send(true)}
 if(path==='/records')return send(db.prepare('SELECT * FROM records ORDER BY rowid DESC').all())
 if(path==='/visits'){
  const all=db.prepare('SELECT * FROM visits ORDER BY rowid DESC').all()
  const today=new Date(Date.now()+23400000).toISOString().slice(0,10)
  const todayRows=all.filter(v=>new Date(new Date(v.at).getTime()+23400000).toISOString().slice(0,10)===today)
  const uniq=rows=>new Set(rows.map(v=>v.ip+'|'+v.ua)).size
  const devices={}
  for(const v of all)devices[deviceOf(v.ua)]=(devices[deviceOf(v.ua)]||0)+1
  return send({total:all.length,unique:uniq(all),today:todayRows.length,todayUnique:uniq(todayRows),devices,
   recent:all.slice(0,50).map(v=>({at:v.at,ip:v.ip,device:deviceOf(v.ua),model:friendlyModel(v.model||modelOf(v.ua)),os:v.os||osOf(v.ua),browser:browserOf(v.ua),screen:v.screen||'',lang:v.lang||'',tz:v.tz||'',standalone:v.standalone||''}))})
 }
 if(path==='/save'){
 const {id,imei='',price,paid}=data
 const mode=data.pdf?'pdf':data.mode
 const date=data.pdf?data.date:new Date(Date.now()+23400000).toISOString().slice(0,10)
 if(typeof data.model!=='string'||typeof id!=='string'||typeof imei!=='string'||!['pdf','cost','direct'].includes(mode))return send('Invalid input',400)
 const model=fullModel(data.pdf?data.brand:'',data.model)
 if(!model||model.length>100||privateNumber(model))return send('Brand / Model အကွက်တွင် ဖုန်းအမည် ထည့်ပါ။',400)
 if(!/^[A-Z0-9-]{4,50}$/.test(id)||(imei&&!/^(\d{15})( \d{15}){0,3}$/.test(imei))||!Number.isSafeInteger(price)||price<0||price>Number.MAX_SAFE_INTEGER-23000||typeof paid!=='boolean'||!/^\d{4}-\d\d-\d\d$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)return send('ID၊ IMEI နှင့် ဈေးနှုန်းကို ပြန်စစ်ပါ။',400)
 const old=find(id)
 if(old?.imei&&data.pdf&&!old.imei.split(' ').every(n=>imei.split(' ').includes(n)))return send('Application ID တူပြီး IMEI ကွဲနေပါတယ်။ မှတ်တမ်းကို ပြန်စစ်ပါ။',409)
 if(old&&!data.pdf&&data.edit!==id)return send('ID ရှိပြီးသားပါ။ မှတ်တမ်းကို ရွေးပြီး ပြင်ပါ။',409)
 put.run(id,model.split(' ')[0],model,imei,price,+paid,data.pdf?date:(old?.date||date),mode)
 return send(true)
 }
 send('Not found',404)
 }catch{send('Request failed',400)}
}).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port))

