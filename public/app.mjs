import {customerPrice,fullModel,digits,privateNumber} from './pricing.mjs'
import {parseReport} from './report.mjs'
const $=id=>document.getElementById(id)
const form=$('record'), f=form.elements, modal=$('login').closest('dialog')
const money=n=>n.toLocaleString('en-US')
let prices=[],records=[],editing=''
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
 const q=$('query').value.trim().toLowerCase().split(/\s+/),brand=$('brand').value
 let rows=prices.filter(r=>(!brand||r.brand===brand)&&q.every(s=>(r.brand+' '+r.model).toLowerCase().includes(s)))
 const sort=$('sort').value
 if(sort==='low')rows=[...rows].sort((a,b)=>a.price-b.price)
 if(sort==='high')rows=[...rows].sort((a,b)=>b.price-a.price)
 if(sort==='name')rows=[...rows].sort((a,b)=>a.model.localeCompare(b.model))
 $('count').textContent=rows.length?rows.length+' ခု':''
 $('clearSearch').hidden=!$('query').value
 document.querySelectorAll('#brandChips button').forEach(c=>c.classList.toggle('on',c.dataset.brand===brand))
 const fragment=document.createDocumentFragment()
 $('empty').hidden=!!rows.length
 $('listTitle').textContent=q[0]||brand?'ရှာဖွေမှုရလဒ်':'အခွန်ဈေးနှုန်းစာရင်း'
 for(const r of rows){
 const tr=el('tr',''),cell=el('td',''),name=el('div',r.model)

 const mi=/^(xiaomi|redmi)$/i.test(r.brand)
 cell.append(el('span',mi?'mi':r.brand[0].toUpperCase(),mi?'badge mi':'badge'),name)
 const priceCell=el('td','')
  priceCell.append(el('div',money(r.price)+' ကျပ်'),el('span',r.confirmed?'အတည်ပြု':'ခန့်မှန်း','tag '+(r.confirmed?'ok':'est')))
  tr.append(cell,priceCell)
 fragment.append(tr)
 }
 $('prices').replaceChildren(fragment)
}
$('search').onsubmit=e=>{e.preventDefault();render();$('listTitle').scrollIntoView({behavior:'smooth',block:'nearest'})}
let frame
$('sort').onchange=()=>render()
$('clearSearch').onclick=()=>{$('query').value='';render();$('query').focus()}
$('query').oninput=$('brand').onchange=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(render)}
async function load(){
 const key='ceir-public-prices-v1'
 try{
  prices=await api('prices')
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
 const selected=$('brand').value
 $('brand').length=1
 for(const b of new Set(prices.map(r=>r.brand).sort()))$('brand').add(new Option(b,b))
 $('brand').value=selected
 const brands=[...new Set(prices.map(r=>r.brand).sort())]
 $('statModels').textContent=prices.length||'—'
 $('statBrands').textContent=brands.length||'—'
 $('statLowest').textContent=prices.length?money(Math.min(...prices.map(r=>r.price)))+' ကျပ်':'—'
 const chips=$('brandChips');chips.replaceChildren()
 for(const b of ['',...brands]){
  const c=el('button',b||'အားလုံး');c.dataset.brand=b
  c.onclick=()=>{$('brand').value=b;render()}
  chips.append(c)
 }
 render()
}
window.addEventListener('focus',()=>{if(!$('home').hidden)load().catch(console.error)})
load().catch(e=>$('listTitle').textContent=e.message)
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
function list(){
 $('rows').replaceChildren()
 for(const r of records){
 if(![r.id,r.imei,r.model,r.brand].join(' ').toLowerCase().includes($('filter').value.toLowerCase()))continue
 const tr=el('tr',''),cell=el('td',''),btn=el('button',r.id)
 btn.onclick=async()=>{if(!await finish())return;show(records.find(x=>x.id===r.id));message('');form.scrollIntoView({block:'center'})}
 cell.append(btn);tr.append(cell,el('td',fullModel(r.brand,r.model)),el('td',r.imei),el('td',money(r.price)),el('td',privateNumber(r.model)?'Model ပြင်ပါ':money(customerPrice(r.price,r.mode))),el('td',r.paid?'Paid':'Unpaid'))
 $('rows').append(tr)
 }
}
$('filter').oninput=list
async function refresh(){
 records=await api('records',{})
 list()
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
 const file=e.target.files[0]
 if(!file)return
 e.target.value='';$('upload').disabled=true;form.inert=true;$('rows').inert=true;message('PDF ဖတ်နေပါသည်…')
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
 }catch(err){message(err.message,true)}
 finally{form.inert=false;$('rows').inert=false;$('upload').disabled=false;if(task)await task.destroy()}
}


const themeBtn=$('theme')
function applyTheme(dark){
 document.documentElement.dataset.theme=dark?'dark':'light'
 themeBtn.querySelector('img').src=dark?'/icons/sun.svg':'/icons/moon.svg'
 try{localStorage.setItem('ceir-theme',dark?'dark':'light')}catch{}
}
let savedTheme;try{savedTheme=localStorage.getItem('ceir-theme')}catch{}
applyTheme(savedTheme?savedTheme==='dark':matchMedia('(prefers-color-scheme: dark)').matches)
themeBtn.onclick=()=>applyTheme(document.documentElement.dataset.theme!=='dark')

$('submitEstimate').onsubmit=async e=>{
 e.preventDefault()
 const form=e.target,msg=$('submitMsg'),btn=form.querySelector('button')
 msg.textContent='တင်သွင်းနေပါသည်…';msg.className='';btn.disabled=true
 try{
  const res=await fetch('/submit-estimate',{method:'POST',body:new FormData(form)})
  const value=await res.json().catch(()=>null)
  if(!res.ok)throw Error(value||'တင်သွင်းမှု မအောင်မြင်ပါ။')
  form.reset();msg.textContent='တင်သွင်းပြီးပါပြီ။ စစ်ဆေးအတည်ပြုပြီးပါက ခန့်မှန်းစာရင်းထဲ ပေါ်လာပါမယ်။';msg.className='ok'
 }catch(err){msg.textContent=err.message;msg.className='error'}
 btn.disabled=false
}
