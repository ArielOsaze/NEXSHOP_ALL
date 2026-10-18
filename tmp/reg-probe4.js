const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
const {startPortalFixture}=require("C:/Users/ariel/Documents/NexShop 1.2/regtest/portal-reseller-fixture");
(async()=>{const f=await startPortalFixture();const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
await p.setViewport({width:1440,height:1000});await p.goto(f.base+"/portal-reseller",{waitUntil:"networkidle2"});await p.waitForSelector("#sectionAuth",{visible:true});
await p.evaluate(()=>document.getElementById("tabBtnRegister")?.click());await new Promise(r=>setTimeout(r,500));
console.log(JSON.stringify(await p.evaluate(()=>{const bt=document.querySelector(".pw-lihat");const tx=bt.querySelector(".pw-lihat__teks");const S=e=>{const s=getComputedStyle(e);return{c:s.color,fill:s.webkitTextFillColor,bi:s.backgroundImage,bg:s.backgroundColor,bc:s.borderColor,bw:s.borderWidth,shadow:s.boxShadow,fs:s.fontSize,fw:s.fontWeight};};
const rules=[];for(const sh of document.styleSheets){let rs;try{rs=sh.cssRules}catch(e){continue}for(const r of rs){if(!r.selectorText||!r.style)continue;let m=false;try{m=bt.matches(r.selectorText)||tx.matches(r.selectorText)}catch(e){continue}if(m&&(r.style.backgroundImage||r.style.backgroundColor||r.style.webkitTextFillColor||r.style.borderColor))rules.push({f:(sh.href||"").split("/").pop(),sel:r.selectorText.slice(0,90),bi:r.style.backgroundImage,bg:r.style.backgroundColor,fill:r.style.webkitTextFillColor,bc:r.style.borderColor});}}
return{btn:S(bt),txt:S(tx),rules:rules.slice(0,10)};}),null,2));
await b.close();await new Promise(r=>f.server.close(r));})().catch(e=>{console.error(e);process.exit(1)});
