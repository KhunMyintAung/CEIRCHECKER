import {randomBytes,createCipheriv,createDecipheriv,scryptSync} from 'node:crypto'

export class SetupError extends Error {}
export async function callPOS(token,name,args={}){
 if(!['list_categories','list_items','branches'].includes(name))throw Error('Invalid tool')
 const res=await fetch('https://app.maharpos.shop/api/mcp',{
  method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),
  headers:{'Content-Type':'application/json',Accept:'application/json, text/event-stream',Authorization:'Bearer '+token,'MCP-Protocol-Version':'2025-06-18'},
  body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})
 })
 if([401,403].includes(res.status))throw new SetupError('MCP Token နဲ့ ဖတ်ခွင့်ကို စစ်ပါ။')
 if(!res.ok)throw Error('POS unavailable')
 const {result,error}=await res.json()
 if(error||result?.isError)throw new SetupError('Mahar POS မှာ inventory:read ခွင့်နဲ့ Token သက်တမ်းကို စစ်ပါ။')
 const data=result?.structuredContent??JSON.parse(result.content[0].text)
 if(!data||data.error)throw Error('Invalid response')
 return data
}

// Only authenticated settings are stored. The key is derived from the local admin secret.
export function settingsStore(db,password){
 db.exec('CREATE TABLE IF NOT EXISTS quick_settings(id INTEGER PRIMARY KEY, value BLOB NOT NULL)')
 const key=scryptSync(password,'Mahar Shwe CEIR / Ask QUICK 1',32)
 let current
 return {
  get(){
   if(current!==undefined)return current
   const row=db.prepare('SELECT value FROM quick_settings WHERE id=1').get()
   if(!row)return null
   const bytes=Buffer.from(row.value)
   const cipher=createDecipheriv('aes-256-gcm',key,bytes.subarray(0,12))
   cipher.setAuthTag(bytes.subarray(12,28))
   current=JSON.parse(Buffer.concat([cipher.update(bytes.subarray(28)),cipher.final()]).toString())
   return current
  },
  set(value){
   if(!value)db.exec('DELETE FROM quick_settings WHERE id=1')
   else{
    const nonce=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,nonce)
    const body=Buffer.concat([cipher.update(JSON.stringify(value)),cipher.final()])
    db.prepare('INSERT OR REPLACE INTO quick_settings VALUES(1,?)').run(Buffer.concat([nonce,cipher.getAuthTag(),body]))
   }
   current=value
  }
 }
}

export async function categories(token,call=callPOS){
 if(!/^mcp_[A-Za-z0-9_-]{20,150}$/.test(token))throw new SetupError('mcp_ နဲ့ စတဲ့ Mahar POS Token ထည့်ပါ။')
 const all=[]
 for(let offset=0;offset<4000;offset+=200){
  const page=await call(token,'list_categories',{offset,limit:200})
  for(const c of page.itemCategories){
   if(c.active!==false&&c.id&&c.name)all.push({id:c.id,name:c.parent?c.parent+' / '+c.name:c.name})
  }
  if(page.itemCategories.length<200||offset+200>=page.itemCategoriesTotal||!page.hasMore)break
 }
 return all
}
