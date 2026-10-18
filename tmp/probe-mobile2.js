const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
const {startPortalFixture}=require("C:/Users/ariel/Documents/NexShop 1.2/regtest/portal-reseller-fixture");
(async()=>{const f=await startPortalFixture();const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
p.on("pageerror",e=>console.log("ERR:",e.message));
await p.evaluateOnNewDocument(()=>{sessionStorage.setItem("nexshop-reseller-token","fixture-token");sessionStorage.setItem("nexshop-reseller-user",JSON.stringify({fullname:"Ariel Budi",member_code:"M26001BQCNW46PT"}));});
await p.setViewport({width:390,height:844});await p.goto(f.base+"/portal-reseller",{waitUntil:"networkidle2"});await new Promise(r=>setTimeout(r,1800));
console.log("mobile",JSON.stringify(await p.evaluate(()=>{const i=s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect();return[Math.round(r.x),Math.round(r.width),getComputedStyle(e).display]};return{layout:i(".tv-console-layout"),main:i(".tv-console-main"),sidebar:i(".tv-sidebar"),topbar:i(".tv-portal-topbar"),view:i("#view-dashboard"),card:i("#view-dashboard .tvd-stat")};})));
// register tab
await p.evaluate(()=>document.getElementById("tabBtnRegister")?.click());await new Promise(r=>setTimeout(r,900));
console.log("register",JSON.stringify(await p.evaluate(()=>{const pan=document.getElementById("authPaneRegister");const t=document.getElementById("axAuthTitle");const fields=["regFullName","regStoreName","regWhatsapp","regEmail","regPassword","regPasswordConfirm"].map(id=>{const e=document.getElementById(id);return e?[id,e.getBoundingClientRect().width>0]:[id,null]});const widths=[...pan.querySelectorAll("input,select")].slice(0,8).map(e=>Math.round(e.getBoundingClientRect().width));return{hidden:pan.hidden,title:t&&t.textContent,fields,widths,turnstile:!!document.getElementById("resellerRegisterTurnstile"),tcfg:document.getElementById("resellerLoginTurnstile")?.hidden};})));
await p.screenshot({path:"C:/Users/ariel/Documents/NexShop 1.2/tmp/register-390.png"});
await b.close();await new Promise(r=>f.server.close(r));})().catch(e=>{console.error(e);process.exit(1)});
