import {digits} from './pricing.mjs'

const tax=/ceir|အခွန်|အခွံ|ခွန်ဆောင်|ခွန်စျေး|\btax\b|အခွန်ဆောင်/i
const parts=/မှန်|မျက်နှာပြင်|ဘက်ထရီ|ဘတ္ထရီ|အားသွင်း|နောက်ဖုံး|ကင်မရာ|အပိုပစ္စည်း|ပစ္စည်း|စပီကာ|lcd|oled|touch|battery|display|screen|glass|spare\s*part|charging|flex|camera|speaker|cover|housing|connector|stock|charger|power button|earpiece|motherboard|ဘက်ထရီ/i
const variant=/^(?:pro|max|plus|ultra|mini|lite|[45]g|se|pro max|pro plus|pro [45]g)$/i
function extract(text){
 return (digits(text).toLowerCase().replace(/အိုင်ဖုန်း/g,' iphone ').replace(/ဆမ်ဆောင်း/g,' samsung ').replace(/ရှောင်မီ/g,' xiaomi ').replace(/ရက်ဒ်မီ|ရက်မီ/g,' redmi ').replace(/နုတ်|နော့တ်/g,' note ')
 .replace(/\+/g,' plus ').replace(/ceir|အခွန်/gi,' ').match(/[a-z0-9]+/g)||[])
 .filter(w=>! /^(tax|price|how|much|cost|for|the|a|is|what|of|on|phone|model|please|check|pay|to|about|my|in|mmk|ks|show|me|fee|fees|duty|registration|and|what's|sprice|can|you|tell|it|hello|hi|hey|imei|taxes|what|s)$/i.test(w)).join(' ')
}
function previous(messages){
 for(const m of messages.slice(0,-1).reverse()){
  const term=extract(m.replace(new RegExp(parts.source,'gi'),' '))
  if(term&&!variant.test(term)&&!/^(\d+)$/.test(term))return term
 }
 return ''
}
const compact=s=>s.replace(/\s+/g,'')
// Suggest close spellings only when numeric generations and variants still agree.
function closeSpelling(a,b){
 if(a.length<5||Math.abs(a.length-b.length)>2)return false
 const numbers=s=>(s.match(/\d+/g)||[]).join(':')
 const variants=s=>(s.match(/pro|max|plus|lite|ultra|mini|4g|5g/g)||[]).join(':')
 if(!numbers(a)||numbers(a)!==numbers(b)||variants(a)!==variants(b))return false
 let prev=Array.from({length:b.length+1},(_,i)=>i)
 for(let i=1;i<=a.length;i++){
  const row=[i]
  for(let j=1;j<=b.length;j++)row.push(Math.min(prev[j]+1,row[j-1]+1,prev[j-1]+Number(a[i-1]!==b[j-1])))
  prev=row
 }
 return prev[b.length]<=(a.length>=8?2:1)
}
const price=r=>r.price.toLocaleString('en-US')+' ကျပ်'+(r.confirmed===false?' (ခန့်မှန်း — Not Verified)':' (တိကျ — Verified)')
export function taxAnswer(messages,prices){
 const last=messages.at(-1)
 if(!tax.test(last)){
  if(parts.test(last))return null
  if(!extract(last)&&/ရော|ဘယ်လောက်|စျေး|ဈေး|ရှိလား|cheapest|price/i.test(last)){
   const topic=messages.slice(0,-1).reverse().find(t=>parts.test(t)||tax.test(t)||extract(t))
   if(topic&&parts.test(topic)&&!tax.test(topic))return null
  }
 }
 let term=extract(last)
 const prior=previous(messages)
 if(!term&&/ရော|ခွန်|ceir|ဘယ်လောက်|ဈေး|စျေး|tax|price/i.test(last))term=prior
 if(prior&&variant.test(term))term=prior.replace(/\s+(pro|max|plus|ultra|mini|lite|[45]g|se)(\s+(max|plus|[45]g))?$/,'')+' '+term
 if(prior&&/^\d{1,3}$/.test(term)&&/\d/.test(prior))term=prior.replace(/\d.*$/,term)
 if(!term||!/[a-z]/.test(term)||/\d{15}/.test(compact(term)))return {text:'CEIR အခွန်ဈေး စစ်ဖို့ ဖုန်းမော်ဒယ် ရေးပေးပါ။ ဥပမာ Redmi Note 13။'}
 const q=compact(term)
 const rows=prices.map(r=>({...r,key:compact(extract(r.model))})).filter(r=>r.key)
 const exact=rows.filter(r=>r.key===q||r.key.replace(/^xiaomi(?=redmi|poco)|^apple(?=iphone)/,'')===q.replace(/^xiaomi(?=redmi|poco)|^apple(?=iphone)/,'')||(q.length>=5&&r.key.endsWith(q)&&r.key.length-q.length<=12))
 if(exact.length===1)return {exact:true,text:exact[0].model+' အတွက် CEIR အခွန်ဆောင်ဈေးက '+price(exact[0])+' ပါ။'}
 const candidates=rows.filter(r=>{
  const start=r.key.indexOf(q)
  if(start<0||q.length<3)return false
  const end=start+q.length
  return !(/\d$/.test(q)&&/\d/.test(r.key[end]||''))
 })
 if(!candidates.length) candidates.push(...rows.filter(r=>closeSpelling(q,r.key)))
 if(candidates.length){
  const lines=candidates.slice(0,6).map(r=>r.model+' — '+price(r))
  return {related:true,text:'မော်ဒယ်အတိအကျ စစ်ပေးပါ။ ဆက်စပ် CEIR ဈေးတွေကတော့\n'+lines.join('\n')+(candidates.length>6?'\nမော်ဒယ်အပြည့်အစုံနဲ့ ထပ်မေးနိုင်ပါတယ်။':'')}
 }
 const label=term.replace(/\b[a-z]/g,c=>c.toUpperCase()).replace(/Iphone/g,'iPhone').replace(/([45])g/g,'$1G')
 return {text:label+' အတွက် CEIR အခွန်ဈေး စာရင်းမှာ မရှိသေးပါ။ မော်ဒယ်အမည် စစ်ပြီး ဆိုင်ကို မေးမြန်းပေးပါ။'}
}
