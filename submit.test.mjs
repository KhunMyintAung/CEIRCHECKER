import test from 'node:test'
import assert from 'node:assert/strict'
import {parseMultipart} from './submit.mjs'
test('parseMultipart reads fields and image file',()=>{
 const boundary='----testboundary'
 const body=Buffer.concat([
  Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="brand"\r\n\r\nRedmi\r\n`),
  Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="image"; filename="shot.png"\r\nContent-Type: image/png\r\n\r\n`),
  Buffer.from([0x89,0x50,0x4e,0x47,0x00,0xff]),
  Buffer.from(`\r\n--${boundary}--\r\n`)])
 const{fields,files}=parseMultipart(body,'multipart/form-data; boundary='+boundary)
 assert.equal(fields.brand,'Redmi')
 assert.equal(files.image.type,'image/png')
 assert.equal(files.image.data.length,6)
 assert.equal(files.image.data[5],0xff)
})
