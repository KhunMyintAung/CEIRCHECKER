import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {settingsStore} from './pos.mjs'
import {lookup,screenRequest} from './quick.mjs'
test('explicit display query overrides tax intent without dropping A3s suffix',()=>{
 for(const question of ['Oppo A3s မှန်ရှိလး','Oppo A3s မှန်ရှိလား','Oppo A၃s LCD']){
 assert.deepEqual(screenRequest(question),{intent:'parts',model:'Oppo A3s',part:'LCD'})
 }
 assert.equal(screenRequest('Oppo A3s အခွန်ဘယ်လောက်လဲ'),null)
 assert.equal(screenRequest('Oppo A3s မှန်ကာရှိလား').part,'Screen Protector')
 assert.equal(screenRequest('မှန်ရော'),null)
})
test('restricted category and public fields only',async()=>{
 const config={category:'parts',token:'demo'}
 const result=await lookup(config,{intent:'parts',model:'Note 13',part:'lcd'},async(token,name,args)=>{
 assert.equal(args.category,'parts')
 assert.equal(name,'list_items')
 return {items:[{name:'Note 13 Display',price:18000,costPrice:5,totalStock:2,barcode:'secret'}, {name:'Note 13 Battery',price:123,totalStock:5},{name:'Note 13 LCD Pro',totalStock:0,price:22000}]}
 })
 assert.deepEqual(result.items,[{name:'Note 13 Display',available:true,price:18000,currency:'MMK'},{name:'Note 13 LCD Pro',available:false,price:22000,currency:'MMK'}])
})
test('Vivo Y11 မှန် matches the LCD category, separates protectors and Y11s',async()=>{
 const config={category:'parts',token:'demo'}
 const ask=question=>lookup(config,{intent:'parts',model:'Vivo Y11',part:'Glass',alias:'ရှေ့မှန်'},async()=>({items:[
  {name:'Vivo Y11 2019/Y12 2019/Y15 2019/Y17 2019/Y3',category:'LCD',price:80000,totalStock:1},
  {name:'Vivo Y11s',category:'LCD',price:95000,totalStock:1},
  {name:'Vivo Y11 Tempered Glass',category:'Screen Protector',price:3500,totalStock:2}
 ]}),question)
 const lcd=await ask('Vivo Y11 မှန်ရှိလား')
 assert.deepEqual(lcd.items.map(i=>i.price),[80000])
 assert.match(lcd.text,/ရှိပါတယ်။ ရောင်းဈေး 80,000/)
 const protector=await ask('Vivo Y11 မှန်ကာရှိလား')
 assert.deepEqual(protector.items.map(i=>i.price),[3500])
})
test('keys encrypted and removable across restarts',()=>{
 const db=new DatabaseSync(':memory:')
 const value={key:'sensitive-value',token:'demo'}
 settingsStore(db,'admin').set(value)
 assert.ok(!Buffer.from(db.prepare('select value from quick_settings').get().value).includes(value.key))
 assert.deepEqual(settingsStore(db,'admin').get(),value)
 settingsStore(db,'admin').set(null)
 assert.equal(settingsStore(db,'admin').get(),null)
})
