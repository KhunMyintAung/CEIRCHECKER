import test from 'node:test'
import assert from 'node:assert/strict'
import {parseReference,mergeEstimates} from './estimates.mjs'
test('parseReference reads embedded rows',()=>{
 const rows=parseReference('const n=[{brand:"Redmi",model:"Redmi 6A",amount:66623},{brand:"iPhone",model:"iPhone 16",amount:665485}];')
 assert.equal(rows.length,2);assert.equal(rows[1].amount,665485)
})
test('mergeEstimates: managed overrides community overrides reference',()=>{
 const rows=mergeEstimates(
  [{brand:'Samsung',model:'S25 FE',amount:100}],
  [{brand:'Samsung',model:'S25 FE',amount:200}],
  [{brand:'samsung',model:'S25 FE',amount:300},{brand:'OPPO',model:'Reno 12',amount:0}])
 assert.equal(rows.length,1);assert.equal(rows[0].amount,300)
})
