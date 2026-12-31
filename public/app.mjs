import {customerPrice,fullModel,digits,privateNumber} from './pricing.mjs'
import {parseReport} from './report.mjs'
const $=id=>document.getElementById(id)
const form=$('record'), f=form.elements, modal=$('login').closest('dialog')
const money=n=>n.toLocaleString('en-US')
let prices=[],estimates=[],records=[],editing='',loaded=false
async function api(path,data){
 const res=await fetch('/'+path,data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),keepalive:path==='save'}:{})
 const value=await res.json()
 if(!res.ok){
 if(res.status===401&&!$('desk').hidden)location.reload()
 throw Error(value)
 }
 return value
}
function el(tag,text,cls=''){
 const node=document.createElement(tag);node.textContent=text;node.className=cls;return node
}
function render(){
 const q=$('query').value.trim().toLowerCase().split(/\s+/),brand=''
 const searching=!!$('query').value.trim()
 const compact=s=>s.toLowerCase().replace(/[^a-z0-9]/g,'')
 let rows=[...prices,...(searching?estimates:[])].filter(r=>q.every(s=>(r.brand+' '+r.model).toLowerCase().includes(s))||compact(r.brand+r.model).includes(compact($('query').value)))
 $('clearSearch').hidden=!$('query').value
 const fragment=document.createDocumentFragment()
 $('empty').hidden=!!rows.length
 $('empty').textContent=!loaded?'ရှာဖွေနေပါသည်…':searching?'မော်ဒယ် မတွေ့ပါ။':''
 let rowNo=0
 for(const r of rows){
 const tr=el('tr',''),cell=el('td',''),name=el('div',r.model)

 cell.append(name)
 const priceCell=el('td',money(r.price),'price')
  const tagCell=el('td','')
  tagCell.append(el('span',r.confirmed?'တိကျ • Verified':'ခန့်မှန်း • Not Verified','tag '+(r.confirmed?'ok':'est')))
  tr.append(el('td',String(++rowNo),'num'),cell,priceCell,tagCell)
  tr.className='clickable';tr.title=r.model
  tr.onclick=()=>{$('query').value=r.model;render();window.scrollTo({top:0,behavior:'smooth'})}
 fragment.append(tr)
 }
 $('prices').replaceChildren(fragment)
 const norm=s=>s.toLowerCase().replace(/[^a-z0-9]/g,'')
 const exact=searching?rows.find(r=>{const m=norm(r.model),qq=norm($('query').value);return m===qq||norm(r.brand+' '+r.model)===qq||(qq.length>=5&&m.endsWith(qq)&&m.length-qq.length<=norm(r.brand).length)}):null
 const card=$('exactCard')
 document.querySelector('.hero h1').hidden=!!exact
 document.querySelector('.hero>p').hidden=!!exact
 document.querySelector('.hero .eyebrow').hidden=!!exact
 if(exact){
  card.hidden=false
  card.className='exact-card '+(exact.confirmed?'verified':'estimate')
  card.replaceChildren(
   el('div',exact.model,'exact-model'),
   el('div',money(exact.price)+' ကျပ်','exact-price'),
   el('div',exact.confirmed?'ဈေးနှုန်း အတိအကျ ကုန်ကျပါမယ်':'ကျသင့်ပါမယ်','exact-label'),
   el('span',exact.confirmed?'စစ်ဆေးပြီး • Verified':'ခန့်မှန်းသာဖြစ်သည် • Not Verified','tag '+(exact.confirmed?'ok':'est')))
  if(!exact.confirmed){
   const a=document.createElement('a')
   a.href='https://t.me/Mylifemychoice68';a.target='_blank';a.rel='noopener';a.className='exact-contact'
   a.textContent='အခွန်ဆောင်ပေးပါတယ် — Telegram ဆက်သွယ်ရန်'
   card.append(a)
  }
 }else{card.hidden=true;card.replaceChildren()}
}
let frame
$('clearSearch').onclick=()=>{$('query').value='';render();$('query').focus()}
let searchTimer
let imeiTimer
$('query').oninput=()=>{
 clearTimeout(searchTimer);clearTimeout(imeiTimer)
 const digits=$('query').value.replace(/\D/g,'')
 if(/^\d{15}$/.test(digits)){
  imeiTimer=setTimeout(async()=>{
   $('empty').hidden=false;$('empty').textContent='IMEI မှ Model ရှာနေပါသည်…'
   try{
    const res=await fetch('/imei',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({imei:digits})})
    const data=await res.json()
    if(data.model){$('query').value=data.model;render();return}
   }catch{}
   $('empty').textContent='IMEI မှ Model မတွေ့ပါ။ Model အမည် ရိုက်ရှာပါ။'
  },400)
  return
 }
 searchTimer=setTimeout(()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(render)},120)
}
async function load(){
 const key='ceir-public-prices-v1'
 try{
  ;[prices,estimates]=await Promise.all([api('prices'),api('estimates').catch(()=>api('estimates').catch(()=>[]))])
  loaded=true
  $('modelList').replaceChildren(...[...prices,...estimates].map(r=>{const o=document.createElement('option');o.value=r.model;return o}))
  $('offline').hidden=true
  try{localStorage.setItem(key,JSON.stringify({prices,at:Date.now()}))}catch{}
 }catch{
  let saved
  try{saved=JSON.parse(localStorage.getItem(key))}catch{}
  $('offline').hidden=false
  $('offline').textContent=saved?'အွန်လိုင်းမရှိပါ။ နောက်ဆုံးသိမ်းထားသော ဈေးစာရင်း • '+new Date(saved.at).toLocaleString():'ချိတ်ဆက်၍ မရသေးပါ။ အင်တာနက် ပြန်စစ်ပါ။'
  if(!saved)return
  prices=saved.prices
 }
 render()
}
load().catch(console.error)
window.addEventListener('focus',()=>{if(!$('home').hidden)load().catch(console.error)})
function message(text,error=false){$('msg').textContent=text;$('msg').className=error?'error':''}
function amount(){
 const value=digits(f.price.value).trim().replace(/\s*(ks|ကျပ်)$/i,'')
 return /^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(value)?Number(value.replaceAll(',','')):NaN
}
function preview(){
 const n=amount()
 $('preview').textContent='ဖောက်သည်ဈေး • '+(Number.isSafeInteger(n)?money(customerPrice(n,f.mode.value))+' ကျပ်':'—')
}
f.price.oninput=f.mode.onchange=preview
let timer,revision=0,dirty=false,saving=null
function show(r){
 clearTimeout(timer)
 revision++
 dirty=false
 editing=r?.id||''
 f.id.value=editing
 f.model.value=r?fullModel(r.brand,r.model):''
 f.price.value=r?.price??''
 f.mode.value=r?.mode||'cost'
 preview()
 const nums=r?.imei.split(' ')||[]
 f.first.value=nums[0]||'';f.second.value=nums.slice(1).join(' ')
 f.paid.value=r?.paid?'Paid':'Unpaid'

}
$('clear').onclick=async()=>{if(await finish()){show();message('');f.id.focus()}}
f.id.onfocus=()=>{if(editing&&dirty)flush()}
f.id.oninput=()=>{
 const key=f.id.value.toUpperCase().trim()
 const r=records.find(x=>x.id===key)
 if(r){show(r);message('');return}
 if(editing){show();f.id.value=key}
 changed()
}
function showDetail(r){
 const box=$('recordDetail')
 if(!r){box.hidden=true;box.replaceChildren();return}
 const modes={cost:'အဆင့်လိုက် ပေါင်းမယ်',direct:'ဖောက်သည်ဈေး အတိအကျ',pdf:'PDF • အဆင့်လိုက် ပေါင်းမယ်'}
 const rows=[['Application ID',r.id],['Brand / Model',fullModel(r.brand,r.model)],['IMEI',r.imei||'—'],['မူရင်းငွေ',money(r.price)+' ကျပ်'],['တောင်းတဲ့ဈေး (ဖောက်သည်ဈေး)',privateNumber(r.model)?'Model ပြင်ပါ':money(customerPrice(r.price,r.mode))+' ကျပ်'],['ဈေးတွက်နည်း',modes[r.mode]||r.mode],['Status',r.paid?'Paid':'Unpaid']]
 box.replaceChildren(el('h3','မှတ်တမ်း အသေးစိတ်'),...rows.map(([k,v])=>{const d=el('div','','detail-row');d.append(el('span',k),el('strong',v));return d}))
 box.hidden=false
}
function list(){
 $('rows').replaceChildren()
 for(const r of records){
 if(![r.id,r.imei,r.model,r.brand].join(' ').toLowerCase().includes($('filter').value.toLowerCase()))continue
 const tr=el('tr',''),cell=el('td',''),btn=el('button',r.id)
 btn.onclick=async()=>{if(!await finish())return;const rec=records.find(x=>x.id===r.id);show(rec);showDetail(rec);message('');$('recordDetail').scrollIntoView({block:'center',behavior:'smooth'})}
 tr.className='clickable';tr.onclick=()=>btn.onclick()
 cell.append(btn);tr.append(cell,el('td',fullModel(r.brand,r.model)),el('td',r.imei),el('td',money(r.price)),el('td',privateNumber(r.model)?'Model ပြင်ပါ':money(customerPrice(r.price,r.mode))),(()=>{const td=el('td','');const pill=el('span',r.paid?'Paid':'Unpaid','status-pill '+(r.paid?'paid':'unpaid'));td.append(pill);return td})())
 $('rows').append(tr)
 }
}
$('filter').oninput=()=>{list();const q=$('filter').value.trim().toUpperCase();showDetail(records.find(r=>r.id===q)||null)}
setInterval(()=>{if(!$('desk').hidden)refresh()},15000)
async function refresh(){
 records=await api('records',{})
 list()
 try{
  const v=await api('visits',{})
  $('visitSummary').textContent=`စုစုပေါင်း ${v.total} ကြိမ် · လူ ${v.unique} ယောက် · ဒီနေ့ ${v.today} ကြိမ် (လူ ${v.todayUnique} ယောက်) · `+Object.entries(v.devices).map(([k,n])=>k+' '+n).join(' · ')
  $('visitRows').replaceChildren(...v.recent.map(r=>{
   const tr=el('tr','')
   tr.append(el('td',new Date(r.at).toLocaleString('en-GB',{timeZone:'Asia/Yangon'})),el('td',r.ip),el('td',[r.model||r.device,r.os].filter(Boolean).join(' · ')),el('td',[r.browser,r.screen,r.lang,r.standalone].filter(Boolean).join(' · ')))
   return tr
  }))
 }catch{}
}
async function openAdmin(){
 await refresh()
 modal.close();$('home').hidden=true;$('desk').hidden=false;$('admin').textContent='Logout';show()
}
$('admin').onclick=async()=>{
 if(!navigator.onLine){alert('Admin အသုံးပြုရန် အင်တာနက် လိုအပ်ပါသည်။');return}
 if(!$('desk').hidden){if(!await finish())return;await api('logout',{});location.replace('/');return}
 try{await openAdmin()}catch{modal.showModal()}
}
$('cancel').onclick=()=>modal.close()
$('login').onsubmit=async e=>{
 e.preventDefault()
 try{await api('login',{password:e.target.password.value});e.target.reset();await openAdmin()}
 catch(err){document.querySelector('#login .error').textContent=err.message}
}
function draft(){
 const r=Object.fromEntries(new FormData(form))
 const id=r.id.toUpperCase().trim()
 if(!form.checkValidity()||!r.model.trim()||!/^[A-Z0-9-]{4,50}$/.test(id)||!Number.isSafeInteger(amount()))return null
 return {...r,id,imei:[r.first,r.second].join(' ').trim(),price:amount(),paid:r.paid==='Paid',edit:editing}
}
function changed(){
 revision++
 dirty=true
 clearTimeout(timer)
 if(!draft()){
 message('မသိမ်းရသေးပါ။ Application ID၊ Model၊ ငွေပမာဏနဲ့ ဖြည့်ထားတဲ့ IMEI ကို စစ်ပါ။')
 return
 }
 message('အလိုအလျောက် သိမ်းပါမယ်…')
 timer=setTimeout(flush,850)
}
form.addEventListener('input',e=>{if(e.target!==f.id)changed()})
form.onsubmit=e=>{e.preventDefault();flush()}
async function save(r,version){
 await api('save',r)
 if(!r.pdf&&f.id.value.trim().toUpperCase()===r.id)editing=r.id
 $('filter').value=''
 await refresh()
 if(version!==revision)return
 if(r.pdf)show(records.find(x=>x.id===r.id))
 dirty=false
 message(r.id+' • '+r.model+' • '+(r.paid?'Paid':'Unpaid')+' • အလိုအလျောက် သိမ်းပြီးပါပြီ။')
}
async function flush(){
 clearTimeout(timer)
 if(saving)await saving
 if(saving)return
 if(!dirty)return
 const r=draft()
 if(!r)return
 const version=revision
 message('သိမ်းနေပါသည်…')
 saving=save(r,version).catch(err=>{
  if(version===revision)message('မသိမ်းရသေးပါ။ '+err.message,true)
 }).finally(()=>{saving=null})
 await saving
}
async function finish(){
 if(saving)await saving
 if(dirty&&draft())await flush()
 return !dirty||!draft()
}
window.addEventListener('online',()=>{if(dirty)flush();if(!$('home').hidden)load()})
document.addEventListener('visibilitychange',()=>{if(document.hidden&&dirty)flush()})
$('upload').onclick=async()=>{if(await finish())$('pdf').click()}
$('pdf').onchange=async e=>{
 const files=[...e.target.files]
 if(!files.length)return
 e.target.value='';$('upload').disabled=true;form.inert=true;$('rows').inert=true
 let done=0;const failed=[]
 for(const file of files){
  message(`PDF ဖတ်နေပါသည်… (${done+failed.length+1}/${files.length}) ${file.name}`)
  let task
  try{
   if(file.size>8*1024*1024)throw Error('PDF 8 MB အောက်သာ တင်ပါ။')
   const pdf=await import('/pdf.mjs')
   pdf.GlobalWorkerOptions.workerSrc='/pdf.worker.mjs'
   task=pdf.getDocument({data:await file.arrayBuffer(),standardFontDataUrl:location.origin+'/standard_fonts/',isEvalSupported:false})
   const doc=await task.promise
   if(doc.numPages>10)throw Error('PDF စာမျက်နှာများလွန်းပါသည်။')
   const parts=[]
   for(let i=1;i<=doc.numPages;i++){
    const page=await doc.getPage(i)
    for(const item of (await page.getTextContent()).items)if(item.str)parts.push(item.str)
   }
   await save({...parseReport(parts),pdf:true},revision)
   done++
  }catch(err){failed.push(file.name+': '+err.message)}
  finally{if(task)await task.destroy()}
 }
 form.inert=false;$('rows').inert=false;$('upload').disabled=false
 message(`PDF ${done} ခု Auto Save ပြီးပါပြီ။`+(failed.length?' မရတာ: '+failed.join(' · '):''),failed.length>0)
}


const themeBtn=$('theme')
function applyTheme(dark){
 document.documentElement.dataset.theme=dark?'dark':'light'
 themeBtn.querySelector('img').src=dark?'/icons/sun.svg':'/icons/moon.svg'
 try{localStorage.setItem('ceir-theme',dark?'dark':'light')}catch{}
}
let savedTheme;try{savedTheme=localStorage.getItem('ceir-theme')}catch{}
applyTheme(savedTheme?savedTheme==='dark':matchMedia('(prefers-color-scheme: dark)').matches)
themeBtn.onclick=()=>{
 const next=document.documentElement.dataset.theme!=='dark'
 if(document.startViewTransition)document.startViewTransition(()=>applyTheme(next))
 else applyTheme(next)
}


// Ad banner shows only occasionally (about 1 in 4 visits) to keep the page clean.
try{if(Math.random()<0.25)$('adBanner').hidden=false}catch{}

// Detailed visitor beacon (device model via UA hints when available)
;(async()=>{
 try{
  let model='',os=''
  try{const h=await navigator.userAgentData?.getHighEntropyValues(['model','platform','platformVersion']);model=h?.model||'';os=h?.platform?h.platform+' '+(h.platformVersion||''):''}catch{}
  await fetch('/visit',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
   model,os,
   screen:screen.width+'x'+screen.height,
   lang:navigator.language||'',
   tz:Intl.DateTimeFormat().resolvedOptions().timeZone||'',
   standalone:matchMedia('(display-mode: standalone)').matches||navigator.standalone===true
  })})
 }catch{}
})()

// Manual entry wizard: Application ID → Model → IMEI 1/2 → Amount
let step=1
const stepNames=['App ID','Model','IMEI','Amount']
function showStep(n){
 const back=n<step
 step=Math.min(4,Math.max(1,n))
 document.querySelectorAll('#record .step').forEach(s=>{s.hidden=+s.dataset.step!==step;s.classList.toggle('back',back)})
 $('stepBar').replaceChildren(...stepNames.map((name,i)=>{
  const wrap=el('div','','step-item'+(i<step?' on':'')+(i+1===step?' current':''))
  wrap.append(el('span',''),el('small',(i+1)+'. '+name))
  return wrap
 }))
 $('stepBack').hidden=step===1
 $('stepNext').textContent=step===4?'သိမ်းမယ် ✓':'ရှေ့သို့ →'
 const input=document.querySelector(`#record .step[data-step="${step}"] input`)
 if(input)setTimeout(()=>input.focus(),50)
}
function stepValid(){
 if(step===1)return /^[A-Z0-9-]{4,50}$/.test(f.id.value.trim().toUpperCase())
 if(step===2)return f.model.value.trim().length>=2
 if(step===3)return (!f.first.value||/^\d{15}$/.test(f.first.value.trim()))&&(!f.second.value||/^\d{15}( \d{15}){0,2}$/.test(f.second.value.trim()))
 return Number.isSafeInteger(amount())
}
$('stepNext').onclick=()=>{
 if(!stepValid()){message(stepNames[step-1]+' ကို ပြန်စစ်ပါ။',true);return}
 message('')
 if(step<4)showStep(step+1)
 else flush()
}
$('stepBack').onclick=()=>showStep(step-1)
form.addEventListener('keydown',e=>{
 if(e.key==='Enter'&&e.target.tagName==='INPUT'){e.preventDefault();$('stepNext').click()}
})
showStep(1)

// Admin Portal tabs + stats
function showTab(name){
 document.querySelectorAll('#portalTabs button').forEach(b=>b.classList.toggle('on',b.dataset.tab===name))
 document.querySelectorAll('.tab-panel').forEach(s=>s.hidden=s.dataset.panel!==name)
}
document.querySelectorAll('#portalTabs button').forEach(b=>b.onclick=()=>showTab(b.dataset.tab))
function portalStats(){
 $('statTotal').textContent=records.length
 $('statPaid').textContent=records.filter(r=>r.paid).length
 $('statUnpaid').textContent=records.filter(r=>!r.paid).length
 $('statModels').textContent=new Set(records.map(r=>fullModel(r.brand,r.model).toLowerCase())).size
}
const _list=list
list=function(){_list();portalStats()}

// Entry modes: step wizard vs Unpaid single form (no steps)
function entryMode(unpaid){
 form.classList.toggle('all-steps',unpaid)
 $('modeStep').classList.toggle('on',!unpaid)
 $('modeUnpaid').classList.toggle('on',unpaid)
 $('stepBack').hidden=unpaid||step===1
 $('stepNext').hidden=unpaid
 $('saveAll').hidden=!unpaid
 if(unpaid){f.paid.value='Unpaid';document.querySelectorAll('#record .step').forEach(s=>s.hidden=false)}
 else showStep(step)
}
$('modeStep').onclick=()=>entryMode(false)
$('modeUnpaid').onclick=()=>entryMode(true)
$('saveAll').onclick=()=>{
 if(!draft()){message('Application ID၊ Model၊ ငွေပမာဏနဲ့ IMEI ကို စစ်ပါ။',true);return}
 f.paid.value='Unpaid';flush()
}

// Unpaid CSV import — auto save each row
function parseCsv(text){
 const rows=[]
 for(const line of text.split(/\r?\n/)){
  if(!line.trim())continue
  const cells=[];let cur='',quoted=false
  for(let i=0;i<line.length;i++){
   const c=line[i]
   if(c==='"'){if(quoted&&line[i+1]==='"'){cur+='"';i++}else quoted=!quoted}
   else if(c===','&&!quoted){cells.push(cur.trim());cur=''}
   else cur+=c
  }
  cells.push(cur.trim());rows.push(cells)
 }
 return rows
}
$('uploadCsv').onclick=async()=>{if(await finish())$('csv').click()}
$('csv').onchange=async e=>{
 const files=[...e.target.files]
 if(!files.length)return
 e.target.value='';$('uploadCsv').disabled=true
 let done=0;const failed=[]
 for(const file of files){
  try{
   const rows=parseCsv(await file.text())
   const head=rows[0].map(h=>h.toLowerCase())
   const col=name=>head.findIndex(h=>h.includes(name))
   const iId=col('application'),iModel=col('model'),i1=col('imei 1'),i2=col('imei 2'),iPrice=col('price'),iPaid=col('tax payment')
   if(iId<0||iModel<0||iPrice<0)throw Error('CSV header မမှန်ပါ')
   for(const r of rows.slice(1)){
    let model=r[iModel]
    if(!model){
     const imei=String(r[i1]||'').replace(/\D/g,'')
     const res=await fetch('/imei',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({imei})})
     model=(await res.json()).model
     if(!model)throw Error('IMEI '+imei+' မှ Model မတွေ့ပါ')
    }
    const price=Number(String(r[iPrice]).replace(/[^0-9]/g,''))
    const paid=iPaid>=0&&/paid/i.test(r[iPaid])&&!/unpaid/i.test(r[iPaid])
    await save({id:r[iId].toUpperCase(),brand:model.split(' ')[0],model,imei:[r[i1],r[i2]].filter(Boolean).join(' '),price,mode:'cost',paid},revision)
    done++
   }
  }catch(err){failed.push(file.name+': '+err.message)}
 }
 $('uploadCsv').disabled=false
 message(`CSV မှတ်တမ်း ${done} ခု Auto Save ပြီးပါပြီ။`+(failed.length?' မရတာ: '+failed.join(' · '):''),failed.length>0)
}
