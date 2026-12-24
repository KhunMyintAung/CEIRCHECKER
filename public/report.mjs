import {digits} from './pricing.mjs'
export function parseReport(parts){
 const text=digits(parts.join(' ')).replace(/\s+/g,' ')
 const ids=[...text.matchAll(/Application ID\s*:?\s*(MM-[A-Z]+-[A-Z0-9]+)/gi)].map(m=>m[1])
 const date=text.match(/Payment and registration(?: date)?\s*:?\s*(\d\d)\.(\d\d)\.(\d{4})/) 
 const amount=text.match(/Total Tax Amount\s*:?\s*([\d,]+)/i)
 const table=text.split(/No\.?\s+Brand Model IMEI/i)[1]?.split(/Has paid taxes/i)[0]
 const rows=[...(table||'').matchAll(/(?:^|\s)(\d+) (\S+) (.+?) (\d{15})(?=\s|$)/g)]
 if(!/CEIR Report for Application/i.test(text)||!text.includes('Has paid taxes')||!date||!amount||new Set(ids).size!==1||!rows.length||new Set(rows.map(r=>r.slice(1,4).join())).size!==1||rows.length!==(table.match(/\d{15}/g)||[]).length)
 throw Error('Paid CEIR Report တစ်စောင်တွင် ဖုန်းတစ်လုံးသာ ပါရပါမည်။ PDF အချက်အလက်ကို စစ်ပါ။')
 return {id:ids[0],brand:rows[0][2],model:rows[0][3],imei:rows.map(r=>r[4]).join(' '),price:Number(amount[1].replaceAll(',','')),paid:true,date:date[3]+'-'+date[2]+'-'+date[1]}
}
