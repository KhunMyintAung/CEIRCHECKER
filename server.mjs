import {quickRoutes} from './quick.mjs'
import {estimatePrices} from './estimates.mjs'
import {parseMultipart,submitToZest} from './submit.mjs'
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
if(!db.prepare('PRAGMA table_info(records)').all().some(c=>c.name==='mode')){
 db.exec("ALTER TABLE records ADD COLUMN mode TEXT NOT NULL DEFAULT 'direct'")
 // The only paid record before this migration was the original CEIR import.
 db.exec("UPDATE records SET mode='pdf' WHERE paid=1")
}
function publicPrices(){
 const latest=new Map()
 for(const r of db.prepare('SELECT brand,model,price,mode FROM records ORDER BY date DESC,rowid DESC').all()){
 const model=fullModel(r.brand,r.model), key=model.toLowerCase()
 if(!latest.has(key)&&!privateNumber(model))latest.set(key,{brand:model.split(' ')[0],model,price:customerPrice(r.price,r.mode),confirmed:true})
 }
 return [...latest.values()]
}
const quick=quickRoutes(db,password,publicPrices)
const modelKey=m=>m.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
const BRANDS={oppo:'OPPO',vivo:'vivo',iphone:'iPhone',iqoo:'iQOO',oneplus:'OnePlus',samsung:'Samsung',redmi:'Redmi',xiaomi:'Xiaomi',tecno:'Tecno',infinix:'Infinix',honor:'Honor',huawei:'Huawei',google:'Google',realme:'Realme',itel:'Itel'}
async function allPrices(){
 const confirmed=publicPrices()
 const seen=new Set(confirmed.map(r=>modelKey(r.model)))
 const estimates=(await estimatePrices())
  .map(r=>{const model=fullModel(r.brand,r.model);return{brand:BRANDS[r.brand.toLowerCase()]||model.split(' ')[0],model,price:r.amount,confirmed:false}})
  .filter(r=>!seen.has(modelKey(r.model))&&!privateNumber(r.model))
 return [...confirmed,...estimates]
}
const sessions=new Map()
const submitAttempts=new Map()
const find=id=>db.prepare('SELECT * FROM records WHERE id=?').get(id)
const put=db.prepare('INSERT OR REPLACE INTO records VALUES(?,?,?,?,?,?,?,?)')
const port=Number(process.env.PORT||3031)
const domain='ceir.maharshwe.shop'
const files={'/tax-chat.mjs':'public/tax-chat.mjs','/ask.mjs':'public/ask.mjs','/ask.css':'public/ask.css','/sw.js':'public/sw.js','/manifest.webmanifest':'public/manifest.webmanifest','/install.mjs':'public/install.mjs','/mahar-shwe.png':'public/mahar-shwe.png','/mahar-shwe-logo.png':'public/mahar-shwe-logo.png','/pricing.mjs':'public/pricing.mjs','/':'public/index.html','/app.mjs':'public/app.mjs','/report.mjs':'public/report.mjs','/style.css':'public/style.css','/phone.svg':'public/phone.svg'}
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
 if(path==='/prices')return send(await allPrices())
 return send('Not found',404)
 }
 if(req.method==='POST'&&path==='/submit-estimate'){
  const ip=remote?req.headers['cf-connecting-ip']:req.socket.remoteAddress
  const now=Date.now(),recent=(submitAttempts.get(ip)||[]).filter(x=>now-x<3600000)
  if(recent.length>=5)return send('တစ်နာရီအတွင်း တင်သွင်းမှု များနေပါသည်။ နောက်မှ ထပ်စမ်းပါ။',429)
  const chunks=[];let size=0
  for await(const chunk of req){size+=chunk.length;if(size>21*1024*1024)return send('Screenshot ဖိုင် 20 MB ထက် မကျော်ရပါ။',413);chunks.push(chunk)}
  const{fields,files}=parseMultipart(Buffer.concat(chunks),req.headers['content-type']||'')
  const brand=(fields.brand||'').trim(),model=(fields.model||'').trim()
  const totalTax=Number(String(fields.totalTax||'').replace(/[^0-9]/g,''))
  const image=files.image
  if(!brand||brand.length>50||!model||model.length>100||!Number.isSafeInteger(totalTax)||totalTax<=0||!image?.data?.length)
   return send('Brand၊ Model၊ စုစုပေါင်းအခွန်နှင့် CEIR screenshot အားလုံး လိုအပ်ပါသည်။',400)
  if(!['image/jpeg','image/png','image/webp'].includes(image.type))
   return send('JPG၊ PNG သို့မဟုတ် WEBP screenshot ကိုသာ ရွေးပါ။',400)
  recent.push(now);submitAttempts.set(ip,recent)
  try{await submitToZest({brand,model,totalTax,image});return send(true)}
  catch(e){return send(e.message||'တင်သွင်းမှု မအောင်မြင်ပါ။ ထပ်ကြိုးစားပါ။',502)}
 }
 if(req.method!=='POST'||req.headers['content-type']!=='application/json')return send('Invalid request',400)
 let body=''
 req.setEncoding('utf8')
 for await(const chunk of req){body+=chunk;if(body.length>4096)return send('Too large',413)}
 const data=JSON.parse(body)
 const token=req.headers.cookie?.match(/(?:^|; )session=(\w+)/)?.[1]
 if(path==='/ask')return quick(path,data,remote?req.headers['cf-connecting-ip']:req.socket.remoteAddress,send)
 if(path==='/login'){
 attempts=attempts.filter(t=>Date.now()-t<60000)
 if(attempts.length>=8)return send('တစ်မိနစ်ကြာမှ ထပ်စမ်းပါ။',429)
 if(data.password!==password){attempts.push(Date.now());return send('စကားဝှက် မှားနေပါတယ်။',401)}
 const key=randomBytes(32).toString('hex')
 for(const [id,end] of sessions)if(end<=Date.now())sessions.delete(id)
 sessions.set(key,Date.now()+28800000)
 res.setHeader('Set-Cookie','session='+key+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800'+(remote?'; Secure':''))
 return send(true)
 }
 if(!(sessions.get(token)>Date.now()))return send('Admin အဖြစ် ဝင်ပါ။',401)
 if(['/quick/status','/quick/categories','/quick/connect','/quick/disconnect'].includes(path))return quick(path,data,null,send)
 if(path==='/logout'){sessions.delete(token);return send(true)}
 if(path==='/records')return send(db.prepare('SELECT * FROM records ORDER BY rowid DESC').all())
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

