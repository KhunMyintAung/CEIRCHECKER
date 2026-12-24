// Community submission: forwards brand/model/tax + CEIR screenshot to Zest Mobile Shop
// (upload proof, then ceirRates.submit). Zest staff approve before it appears publicly.
const BASE='https://zestmobileshop.com'
export function parseMultipart(body,contentType){
 const boundary=contentType.match(/boundary=(.+)$/)?.[1]?.replace(/^"|"$/g,'')
 if(!boundary)throw Error('Invalid form')
 const fields={},files={}
 const parts=body.toString('latin1').split('--'+boundary)
 for(const part of parts){
  const split=part.indexOf('\r\n\r\n')
  if(split<0)continue
  const head=part.slice(0,split),name=head.match(/name="([^"]+)"/)?.[1]
  if(!name)continue
  let data=part.slice(split+4)
  if(data.endsWith('\r\n'))data=data.slice(0,-2)
  const filename=head.match(/filename="([^"]*)"/)?.[1]
  if(filename!==undefined){
   const type=head.match(/Content-Type:\s*([^\r\n]+)/i)?.[1]?.trim()||'application/octet-stream'
   files[name]={filename,type,data:Buffer.from(data,'latin1')}
  }else fields[name]=Buffer.from(data,'latin1').toString('utf8')
 }
 return{fields,files}
}
export async function submitToZest({brand,model,totalTax,image}){
 const form=new FormData()
 form.append('image',new Blob([image.data],{type:image.type}),image.filename||'ceir-screenshot')
 const up=await fetch(BASE+'/api/upload/ceir-proof',{method:'POST',body:form,signal:AbortSignal.timeout(60000)})
 const uploaded=await up.json().catch(()=>({}))
 if(!up.ok||!uploaded.success)throw Error(uploaded.error||'Screenshot upload failed')
 const res=await fetch(BASE+'/api/trpc/ceirRates.submit?batch=1',{
  method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({'0':{json:{brand,model,totalTax,evidenceUrl:uploaded.url,evidenceKey:uploaded.key}}}),
  signal:AbortSignal.timeout(30000)})
 const data=await res.json().catch(()=>null)
 if(!res.ok||data?.[0]?.error)throw Error(data?.[0]?.error?.json?.message||'Submission failed')
 return true
}
