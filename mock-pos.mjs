if(process.env.TEST_DB!==':memory:'||process.env.PORT!=='3032')throw Error('Only run with isolated local test db')
globalThis.fetch=async(url,options)=>{
 const body=JSON.parse(options.body||'{}')
 if(url==='https://openrouter.ai/api/v1/key')return Response.json({data:{}})
 if(url==='https://openrouter.ai/api/v1/chat/completions'){
 const follow=body.messages.length>2
 if(follow&&!body.messages[1].content.includes('Redmi'))throw Error('history missing')
 return Response.json({choices:[{message:{content:JSON.stringify({intent:'parts',model:'Redmi Note 13',part:follow?'Battery':'LCD'})}}]})
 }
 if(url!=='https://app.maharpos.shop/api/mcp')throw Error()
 const {name,arguments:args}=body.params
 if(name==='list_categories')return Response.json({result:{structuredContent:{itemCategories:[{id:'parts',name:'Spare Part'}]}}})
 if(name!=='list_items'||args.category!=='parts')throw Error()
 return Response.json({result:{structuredContent:{items:[{name:'Redmi Note 13 LCD',price:150000,totalStock:7,costPrice:55555},{name:'Redmi Note 13 Battery',price:60000,totalStock:0}]}}})
}
import https from 'node:https'
import {syncBuiltinESMExports} from 'node:module'
import {EventEmitter} from 'node:events'
import {Readable} from 'node:stream'
https.request=(url,options,callback)=>{
 const req=new EventEmitter()
 req.end=async body=>{
  const response=await fetch(url,{...options,body})
  const stream=Readable.from([await response.text()])
  stream.statusCode=response.status
  callback(stream)
 }
 return req
}
syncBuiltinESMExports()
await import('./server.mjs')
