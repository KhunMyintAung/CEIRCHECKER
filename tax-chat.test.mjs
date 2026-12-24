import {resolveTax} from './quick.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {taxAnswer} from './public/tax-chat.mjs'
const records=[{model:'Redmi Note 13',price:143000},{model:'Redmi Note 13 Pro 5G',price:210000},{model:'Redmi Note 14',price:146000}]
const ask=(...messages)=>taxAnswer(messages,records)?.text
test('CEIR is default, exact model wins over variants',()=>{
 for(const m of ['Redmi Note 13 အခွန်ဆောင်ဘယ်လောက်လဲ','Redmi Note ၁၃','redminote13','Redmi Note 13 CEIR tax price?']){
 assert.match(ask(m),/143,000/)
 assert.doesNotMatch(ask(m),/210,000/)
 }
 assert.match(ask('Redmi Note 13','14 ရော'),/146,000/)
 assert.match(ask('Redmi Note 13','Pro 5G ရော'),/210,000/)
 assert.match(ask('Redmi Note 15','အခွန် ဘယ်လောက်လဲ'),/မရှိသေး/)
 assert.match(ask('Redmi Note 13 LCD','အခွန်ရော'),/143,000/)
 assert.match(ask('redmi ntoe 14'),/146,000/)
 assert.match(ask('Note 13'),/Redmi Note 13.*143,000/)
})
test('AI normalization cannot change the model number, variant or customer price',()=>{
 const fallback={text:'not found'}
 const ai={model:'Redmi Note 14',price:1}
 assert.match(resolveTax(['redmi ntoe 14 အခွန်'],ai,records,fallback).text,/146,000/)
 assert.equal(resolveTax(['redmi ntoe 13 အခွန်'],ai,records,fallback),fallback)
 assert.equal(resolveTax(['redmi ntoe 14 pro'],ai,records,fallback),fallback)
})
test('parts only when requested',()=>{
 assert.equal(ask('Redmi Note 13','မှန်ရော'),undefined)
 assert.equal(ask('Redmi Note 13 LCD','ဘယ်လောက်လဲ'),undefined)
 assert.equal(ask('iPhone 11 Battery'),undefined)
})
