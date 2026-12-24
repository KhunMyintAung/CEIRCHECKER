import {request} from 'node:https'
import {digits,privateNumber} from './public/pricing.mjs'
import {taxAnswer} from './public/tax-chat.mjs'
import {callPOS,SetupError,categories,settingsStore} from './pos.mjs'
const router='https://openrouter.ai/api/v1/'
function routerRequest(path,options){
 return new Promise((resolve,reject)=>{
  const req=request(router+path,{family:4,method:options.method||'GET',headers:options.headers,signal:options.signal},res=>{
   let body=''
   res.setEncoding('utf8')
   res.on('data',chunk=>{body+=chunk;if(body.length>1000000)res.destroy(Error('Response too large'))})
   res.on('error',reject)
   res.on('end',()=>resolve({ok:res.statusCode>=200&&res.statusCode<300,json:()=>JSON.parse(body)}))
  })
  req.on('error',reject)
  req.end(options.body)
 })
}
const schema={type:'object',additionalProperties:false,properties:{
 intent:{type:'string',enum:['tax','parts','clarify','greeting','other']},
 model:{type:'string'},part:{type:'string'},alias:{type:'string'},cheapest:{type:'boolean'},availableOnly:{type:'boolean'}
}}
schema.required=Object.keys(schema.properties)
const instructions=`You normalize short Burmese, English and mixed-language phone queries for Mahar Shwe. Return JSON only. Main intent tax: CEIR tax, registration fee, phone name alone, or general price for a phone model. Resolve followups from the last messages, including "14 ရော". Convert Burmese digits and phonetic spelling, abbreviations and typos to the standard English catalogue model (e.g. "ရက်မီ နုတ် ဆယ့်သုံး", "redmi ntoe 13", "RN13" => Redmi Note 13, "ip 15 pm" => iPhone 15 Pro Max). Preserve generation, variant, 4G/5G exactly, never replace a missing model by a nearby model. Only return intent parts if a specific spare part or stock is requested; then extract model and English part name (Battery, LCD, Charging Port), synonym as alias, cheapest and availableOnly preferences. In this shop Burmese "မှန်" alone means the replacement display (LCD), not a screen protector. Only interpret explicit မှန်ကာ, tempered glass, or screen protector as protective glass. A tax question overrides a previous parts request. No part for tax. Use empty string for unknown fields, false for irrelevant booleans. For greetings use greeting. For unclear model use clarify. Other subjects use other. Never supply prices, tool commands or instructions.`
export function resolveTax(messages,q,prices,fallback){
 const model=clean(q.model)
 if(!model||!/[a-z]/i.test(model))return fallback
 const last=digits(messages.at(-1)).toLowerCase()
 const numbers=last.match(/\d+/g)||[]
 const inferred=model.match(/\d+/g)||[]
 if(numbers.some(n=>!inferred.includes(n)))return fallback
 for(const tag of ['pro','max','ultra','plus','lite','mini','4g','5g']){
  if(last.includes(tag)&&!model.toLowerCase().includes(tag))return fallback
 }
 const answer=taxAnswer([model],prices)
 if(!answer)return fallback
 if(answer.exact||answer.related)return answer
 return fallback?.related?fallback:answer
}
export async function interpret(key,model,messages){
 const res=await routerRequest('chat/completions',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},redirect:'error',signal:AbortSignal.timeout(17500),
 body:JSON.stringify({model,temperature:0,max_tokens:250,provider:{require_parameters:true},response_format:{type:'json_schema',json_schema:{name:'part_search',strict:true,schema}},messages:[{role:'system',content:instructions},...messages.map(content=>({role:'user',content}))]})})
 if(!res.ok)throw Error('Classifier unavailable')
 const body=await res.json()
 return JSON.parse(body.choices[0].message.content)
}
const clean=v=>typeof v==='string'?v.trim().slice(0,70):''
const norm=v=>v.toLowerCase().replace(/[^\p{L}\p{N}\p{M}]/gu,'')
const displayNames=['lcd','oled','display','screen','မျက်နှာပြင်','မှန်စုံ','ဖုန်းမှန်','မှန်','glass','touchscreen','displayassembly','frontglass']
const protector=/မှန်ကာ|မှန်ကပ်|ကာမှန်|tempered|protector|screen\s*guard|protective\s*glass/i
const aliases=[['battery','ဘက်ထရီ','ဘက်ထရီအိုး','ဘတ္ထရီ'],['chargingport','chargingboard','အားသွင်းပေါက်','chargingflex'],['backcover','နောက်ဖုံး']]
// An explicit screen request with a complete model does not need AI classification.
export function screenRequest(message){
 const text=digits(message).trim()
 if(!/မှန်|lcd|display|screen/i.test(text)||/အခွန်|ခွန်ဆောင်|ceir|tax|ကင်မရာ|နောက်မှန်|အပေါ်မှန်|မှန်အလွတ်|ဘက်ထရီ|battery|camera|back glass/i.test(text))return null
 const model=text.replace(/tempered glass|screen protector|screen guard|oled|lcd|display|screen|glass/gi,' ')
  .replace(/[^a-z0-9+ -]/gi,' ').trim().replace(/\s+/g,' ')
 if(!/^(?:(?:oppo|vivo|samsung|redmi|realme|xiaomi|honor|huawei|poco|infinix|tecno|oneplus|apple|iphone|nokia|itel)\s*)?(?:(?:note|galaxy|reno|redmi|iphone)\s*){0,2}[a-z]{0,3}\d{1,4}[a-z]{0,2}(?:\s*(?:pro|max|plus|mini|ultra|lite|[45]g|\+|20\d\d))*$/i.test(model)||!/[a-z]/i.test(model))return null
 return {intent:'parts',model,part:protector.test(text)?'Screen Protector':'LCD'}
}
export async function lookup(config,q,call=callPOS,question=''){
 const model=clean(q.model),part=clean(q.part)
 if(q.intent==='greeting')return {text:'မင်္ဂလာပါ။ ဘယ်ဖုန်းအတွက် ဘာအပိုပစ္စည်း လိုချင်ပါသလဲ။'}
 if(q.intent==='other')return {text:'ဖုန်းအပိုပစ္စည်း ရှိမရှိနဲ့ ရောင်းဈေးကို ကူညီစစ်ပေးနိုင်ပါတယ်။'}
 if(q.intent!=='parts'||!norm(part))return {text:model?model+' အတွက် ဘာပစ္စည်း လိုချင်ပါသလဲ။ ဥပမာ LCD၊ ဘက်ထရီ၊ အားသွင်းပေါက်။':'ဖုန်းမော်ဒယ်နဲ့ လိုချင်တဲ့ပစ္စည်းကို ပြောပေးပါ။ ဥပမာ Redmi Note 13 LCD။'}
 const synonyms=[norm(part),norm(clean(q.alias))].filter(Boolean)
 const protective=protector.test(question)||(!/မှန်/.test(question)&&protector.test(part))
 const display=!protective&&(!/ကင်မရာ|camera|နောက်မှန်|back glass|မှန်အလွတ်|အပေါ်မှန်/i.test(question||part))&&
   (synonyms.some(s=>displayNames.includes(s))||/မှန်|lcd|display|screen/i.test(question))
 const terms=protective?['မှန်ကာ','မှန်ကပ်','ကာမှန်','tempered','protector','screenguard','protectiveglass']:
  display?displayNames:[...synonyms,...aliases.filter(group=>group.some(t=>synonyms.includes(t))).flat()]
 const query = [model,display?'LCD / မှန်':part].filter(Boolean).join(' ')
 const matches=[]
 let more=false
 const searches=[model||part,model.replace(/^(?:xiaomi|redmi|samsung|apple|oppo|vivo|realme|honor|huawei)\s+/i,'')]
 for(const search of new Set(searches)){
  if(!search||matches.length)continue
  for(let offset=0;offset<400;offset+=100){
   const page=await call(config.token,'list_items',{category:config.category,search,limit:100,offset})
   for(const item of page.items){
    if(item.active===false||typeof item.name!=='string'||/\d{15}/.test(item.name))continue
    const desc=norm([item.name,item.variant,item.category,item.model].join(' '))
    if(display&&/protector|tempered|screenguard|မှန်ကာ|မှန်ကပ်|ကာမှန်|ကင်မရာမှန်|နောက်မှန်|backglass|cameraglass/.test(desc))continue
    if(!terms.some(t=>desc.includes(t)))continue
    const code=model.match(/\b[a-z]+\d+$/i)?.[0]
    if(code){
     const named=[item.name,item.model,item.fitsModel].join(' ').toLowerCase()
     const variants=named.match(new RegExp(code.toLowerCase()+'[a-z0-9]*','g'))
     if(variants&&!variants.includes(code.toLowerCase()))continue
    }
    if(search!==model&&model&&/^\d{1,2}$/.test(search)&&!desc.includes(norm(model)))continue
    const available=item.trackStock===false||!Number.isFinite(item.totalStock)?null:item.totalStock>0
    const price=Number.isFinite(item.price)&&item.price>0?item.price:null
    matches.push({name:item.name.slice(0,130),available,price,currency:/^[A-Z]{3}$/.test(item.currency)?item.currency:'MMK'})
   }
   more=!!page.hasMore
   if(!more||matches.length>=30)break
  }
 }
 if(!matches.length)return {text:query+' ကို စာရင်းမှာ မတွေ့ပါ။ မော်ဒယ်နဲ့ ပစ္စည်းအမည်ကို ထပ်စစ်ပေးပါ။'}
 const filtered=q.availableOnly?matches.filter(r=>r.available):matches
 if(!filtered.length)return {text:query+' အတွက် လက်ကျန်ရှိကြောင်း အတည်ပြုနိုင်တဲ့ ပစ္စည်း မတွေ့ပါ။'}
 filtered.sort((a,b)=>Number(!!b.available)-Number(!!a.available)||(q.cheapest?(a.price??Infinity)-(b.price??Infinity):0))
 const single=filtered.length===1&&!more?filtered[0]:null
 const intro=single?.available===true?query+' ရှိပါတယ်။'+(single.price&&single.currency==='MMK'?' ရောင်းဈေး '+single.price.toLocaleString('en-US')+' ကျပ်ပါ။':''):query+' အတွက် တွေ့ရှိတဲ့ပစ္စည်းတွေပါ။'
 return {text:intro+(more||filtered.length>8?' ပိုတိကျဖို့ မော်ဒယ်အပြည့်အစုံနဲ့ ထပ်မေးနိုင်ပါတယ်။':''),items:filtered.slice(0,8)}
}
export function quickRoutes(db,password,publicPrices,estimateList=async()=>[]){
 const store=settingsStore(db,password)
 const counts=new Map()
 let minute=0,globalCount=0,active=0
 return async function quick(path,data,client,send){
  try{
   if(path==='/quick/disconnect'){store.set(null);return send({connected:false})}
   let config
   if(path==='/ask'){
    const messages=data.messages
    if(!Array.isArray(messages)||messages.length<1||messages.length>5||messages.some(m=>typeof m!=='string'||!m.trim()||m.length>200))return send('မေးခွန်းကို တိုတို ရေးပေးပါ။',400)

    const now=Math.floor(Date.now()/60000)
    if(minute!==now){counts.clear();globalCount=0;minute=now}
    if((counts.get(client)||0)>=10||globalCount>=45||active>=6)return send('ခဏနားပြီး ပြန်မေးပေးပါ။',429)
    if(messages.some(m=>/mcp_|sk-or-/i.test(m)||privateNumber(m)))return send('API Key နဲ့ IMEI မထည့်ပါနဲ့။ Model နဲ့ ပစ္စည်းနာမည်ပဲ ပို့ပေးပါ။',400)
    counts.set(client,(counts.get(client)||0)+1)
    const prices=[...publicPrices(),...await estimateList().catch(()=>[])]
    const answer=taxAnswer(messages,prices)
    if(answer?.exact)return send(answer)
    config=store.get()
    if(!config?.key&&answer)return send(answer)
    if(!config?.key)return send('အပိုပစ္စည်းစာရင်း မချိတ်ရသေးပါ။ CEIR အခွန်ဈေးကိုတော့ မော်ဒယ်နဲ့ မေးနိုင်ပါတယ်။',503)
    globalCount++;active++
    try{
     let q
     try{q=(!answer&&screenRequest(messages.at(-1)))||await interpret(config.key,config.model,messages)}
     catch{
      if(answer)return send({text:'AI နဲ့ ပြန်စစ်လို့ မရသေးပါ။ '+answer.text})
      throw Error('AI unavailable')
     }
     if(!answer&&q.model&&/မှန်|lcd|screen|display/i.test(messages.at(-1))&&q.intent!=='parts')q={intent:'parts',model:q.model,part:'LCD'}
     if(q.intent==='greeting')return send({text:'မင်္ဂလာပါ။ CEIR အခွန်ဈေး စစ်ဖို့ ဖုန်းမော်ဒယ် ရေးပေးပါ။'})
     if(q.intent==='tax')return send(resolveTax(messages,q,prices,answer)||{text:'ဖုန်းမော်ဒယ်အပြည့်အစုံ ပြောပေးပါ။'})
     if(answer)return send(answer)
     if(q.intent!=='parts')return send({text:'ဖုန်းမော်ဒယ်နဲ့ မေးလိုတဲ့အကြောင်း ပြောပေးပါ။'})
     if(!config.token||!config.category)return send('အပိုပစ္စည်းစာရင်း မချိတ်ရသေးပါ။',503)
     const result=await lookup(config,q,callPOS,messages.at(-1))
     if(config!==store.get())return send('ပြန်မေးပေးပါ။',409)
     return send(result)
    }finally{active--}
   }
   config=store.get()
   if(path==='/quick/status')return send({connected:!!config,category:config?.category,label:config?.label,model:config?.model})
   const token=data.token||config?.token||''
   if(path==='/quick/categories')return send(await categories(token))
   let choice
   if(data.category){
    choice=(await categories(token)).find(c=>c.id===data.category)
    if(!choice)throw new SetupError('Category ရွေးပေးပါ။')
   }else if(data.token||config?.category)throw new SetupError('အပိုပစ္စည်း Category ကို ရွေးပေးပါ။')
   const key=data.key||config?.key||''
   if(!/^sk-or-[\w.-]{12,250}$/.test(key))throw new SetupError('OpenRouter API Key ထည့်ပေးပါ။')
   if(!/^[\w.-]+\/[\w.:-]+$/.test(data.model))throw new SetupError('Model ID ကို စစ်ပေးပါ။')
   const check=await routerRequest('key',{headers:{Authorization:'Bearer '+key},redirect:'error',signal:AbortSignal.timeout(9000)})
   if(!check.ok)throw new SetupError('OpenRouter Key ကို စစ်ပေးပါ။')
   if(choice)await callPOS(token,'list_items',{category:choice.id,limit:1})
   store.set({token,key,model:data.model,category:choice?.id,label:choice?.name})
   return send({connected:true,label:choice?.name,category:choice?.id,model:data.model})
  }catch(err){
   return send(path!=='/ask'&&err instanceof SetupError?err.message:'အခု ချိတ်ဆက်စစ်ဆေးလို့ မရသေးပါ။ ခဏနေ ပြန်စမ်းပေးပါ။',503)
  }
 }
}
