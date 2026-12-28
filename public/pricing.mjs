export function markup(amount){
 if(amount>=1000000)return 200000
 return 15000+Math.floor(amount/100000)*10000
}
export function customerPrice(amount,mode){
 if(mode==='pdf'||mode==='cost')return Math.ceil((amount+markup(amount))/1000)*1000
 if(mode==='direct')return Math.ceil(amount/1000)*1000
 throw Error('Unknown price mode')
}
export function fullModel(brand,model){
 const name=model.trim().replace(/\s+/g,' ')
 const prefix=brand.trim()
 return name.toLowerCase().startsWith(prefix.toLowerCase())?name:prefix+' '+name
}
export function digits(text){
 return text.replace(/[၀-၉]/g,c=>String(c.charCodeAt(0)-0x1040))
}
export function privateNumber(text){
 return /\d{15}/.test(digits(text).replace(/[\s-]/g,''))
}
