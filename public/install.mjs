const button=document.querySelector('#install')
const guide=document.querySelector('#guide')
let invitation
if('serviceWorker' in navigator&&isSecureContext){
 navigator.serviceWorker.register('/sw.js').catch(console.error)
}
if(matchMedia('(display-mode: standalone)').matches||navigator.standalone)button.hidden=true
window.addEventListener('beforeinstallprompt',e=>{
 e.preventDefault()
 invitation=e
})
window.addEventListener('appinstalled',()=>{button.hidden=true;guide.close();invitation=null})
button.onclick=async()=>{
 if(invitation){
 const prompt=invitation
 invitation=null
 await prompt.prompt()
 return
 }
 guide.showModal()
}
