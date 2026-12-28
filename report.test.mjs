import {customerPrice,privateNumber} from './public/pricing.mjs'
test('client price rules',()=>{
 assert.equal(customerPrice(100000,'cost'),125000)
 assert.equal(customerPrice(200000,'cost'),235000)
 assert.equal(customerPrice(300000,'cost'),345000)
 assert.equal(customerPrice(1000000,'cost'),1200000)
 assert.equal(customerPrice(1300000,'direct'),1300000)
 assert.equal(customerPrice(124600,'pdf'),150000)
 assert.equal(customerPrice(125000,'pdf'),150000)
 assert.equal(customerPrice(125843,'pdf'),151000)
 assert.equal(privateNumber('111111111111111'),true)
})
import test from 'node:test'
import assert from 'node:assert/strict'
import {parseReport} from './public/report.mjs'
const sample= ['CEIR Report for Application Application ID MM-CR-TEST1234','No. Brand Model IMEI','1 Redmi Redmi Note 14 111111111111111','1 Redmi Redmi Note 14 222222222222222','Has paid taxes','Payment and registration 19.12.2026','Total Tax Amount 125843']
test('dual SIM paid receipt',()=>assert.deepEqual(parseReport(sample),{id:'MM-CR-TEST1234',brand:'Redmi',model:'Redmi Note 14',imei:'111111111111111 222222222222222',date:'2026-12-19',price:125843,paid:true}))
test('mixed digits',()=>assert.equal(parseReport([...sample.slice(0,-1),'Total Tax Amount 12၄၆၀၀']).price,124600))
test('reject incomplete receipt',()=>assert.throws(()=>parseReport(sample.slice(0,-2))))
test('reject inconsistent ID',()=>assert.throws(()=>parseReport([...sample,'Application ID MM-CR-DIFFERENT'])))
