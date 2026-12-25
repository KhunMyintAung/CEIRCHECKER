import {taxAnswer} from './tax-chat.mjs'
const $=id=>document.getElementById(id)
async function post(path,data={}){
 const r=await fetch('/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
 const result=await r.json()
 if(!r.ok)throw Error(result)
 return result
}
const keys=$('keys').elements
const category=$('category')
const state=(text,err=false)=>{$('qstate').textContent=text;$('qstate').className=err?'error':''}
function connected(r){
 $('keys').reset()
 category.replaceChildren(new Option('CEIR သီးသန့်',''))
 if(r.category)category.add(new Option(r.label,r.category,true,true))
 keys.modelId.value=r.model||'openai/gpt-4.1-mini'
 $('disconnect').hidden=!r.connected
 state(r.connected?'CEIR AI ချိတ်ထားပါတယ် • '+(r.label||'CEIR သီးသန့်')+' • Key မပြောင်းရင် အကွက်လွတ်ထားပါ။':'CEIR အတွက် OpenRouter Key ပဲ လိုပါတယ်။ အပိုပစ္စည်းအတွက် MCP Token ထည့်ပြီး Category ရွေးပါ။')
}
async function configure(action){
 $('keys').inert=true
 $('disconnect').disabled=true
 state('စစ်ဆေးနေပါတယ်…')
 try{
 const r=await post('quick/'+action,action==='status'||action==='disconnect'?{}:{token:keys.token.value.trim(),key:action==='connect'?keys.key.value.trim():'',model:keys.modelId.value.trim(),category:category.value})
 if(action==='categories'){
 category.replaceChildren(new Option('Category ရွေးပါ',''))
 for(const c of r)category.add(new Option(c.name,c.id))
 state(r.length?'ဖောက်သည်ကို ပြမယ့် Spare Part Category ကို ရွေးပါ။':'Category မတွေ့ပါ။')
 }else connected(r)
 }catch(e){state(e.message,true)}
 finally{$('keys').inert=false;$('disconnect').disabled=false}
}
$('quickSetup').ontoggle=()=>{
 if($('quickSetup').open)configure('status')
 else $('keys').reset()
}
$('readCategories').onclick=()=>configure('categories')
$('keys').onsubmit=e=>{e.preventDefault();configure('connect')}
$('disconnect').onclick=()=>{if(confirm('Ask QUICK ချိတ်ဆက်မှု ဖြုတ်မလား။'))configure('disconnect')}
const chat=$('conversation'),thread=$('thread'),words=$('words')
let history=[],busy=false
function bubble(text,cls='answer'){
 const node=document.createElement('div')
 node.className=cls
 node.textContent=text
 thread.append(node)
 thread.scrollTop=thread.scrollHeight
 return node
}
function reset(){
 history=[]
 thread.replaceChildren()
 words.value=''
 $('chips').hidden=false
 bubble('မင်္ဂလာပါ။ ဘယ်ဖုန်းမော်ဒယ်အတွက် CEIR အခွန်ဈေး သိချင်ပါသလဲ။ မော်ဒယ်အမည်ပဲ ရေးပေးလည်း ရပါတယ်။')
}
reset()
$('resetChat').onclick=reset
function openChat(){chat.showModal();if(!matchMedia('(pointer: coarse)').matches)words.focus()}
$('quick').onclick=openChat
if(new URLSearchParams(location.search).has('ask'))openChat()
$('qclose').onclick=()=>chat.close()
$('chips').onclick=e=>{
 if(e.target.tagName!=='BUTTON')return
 if(e.target.id==='partOption'){
  bubble('ဖုန်းမော်ဒယ်နဲ့ လိုချင်တဲ့အပိုပစ္စည်းကို တွဲရေးပေးပါ။ ဥပမာ Redmi Note 13 LCD ရှိလား။')
  $('chips').hidden=true
  words.focus()
  return
 }
 words.value=e.target.textContent
 $('question').requestSubmit()
}
$('question').onsubmit=async e=>{
 e.preventDefault()
 const msg=words.value.trim()
 if(!msg||busy)return
 busy=true
 $('chips').hidden=true
 $('resetChat').disabled=$('question').querySelector('button').disabled=true
 bubble(msg,'mine')
 words.value=''
 const wait=bubble('စစ်ဆေးနေပါတယ်…')
 try{
 const messages=[...history,msg].slice(-5)
 let result
 try{result=await post('ask',{messages})}
 catch(err){
  if(navigator.onLine&&!(err instanceof TypeError))throw err
  const saved=JSON.parse(localStorage.getItem('ceir-public-prices-v1')||'null')
  if(!saved||!(result=taxAnswer(messages,saved.prices)))throw err
  result.text+='\nအော့ဖ်လိုင်း • '+new Date(saved.at).toLocaleString()+' မှာ သိမ်းထားတဲ့ဈေးပါ။'
 }
 wait.textContent=result.text
 history=messages
 for(const item of result.items||[]){
 const card=document.createElement('div')
 card.className='qitem'
 const name=document.createElement('strong'),status=document.createElement('span'),price=document.createElement('strong')
 name.textContent=item.name
 status.textContent=item.available===null?'လက်ကျန် မသေချာပါ':item.available?'ပစ္စည်းရှိပါတယ်':'ကုန်နေပါတယ်'
 status.className=item.available?'ready':'sold'
 price.textContent=item.price===null?'ဈေးမသတ်မှတ်ရသေးပါ':item.price.toLocaleString('en-US')+' '+(item.currency==='MMK'?'ကျပ်':item.currency)
 card.append(name,status,price)
 thread.append(card)
 }
 }catch(e){wait.textContent=navigator.onLine?e.message:'စစ်ဆေးဖို့ အင်တာနက် ချိတ်ပေးပါ။'}
 finally{
 busy=false
 $('resetChat').disabled=$('question').querySelector('button').disabled=false
 thread.scrollTop=Math.max(0,wait.offsetTop-55)
 }
}
