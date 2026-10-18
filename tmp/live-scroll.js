const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
(async()=>{const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
await p.setViewport({width:390,height:844});await p.goto("https://nexshop.cloud/portal-reseller",{waitUntil:"networkidle2",timeout:60000});await p.waitForSelector("#sectionAuth",{visible:true});
await p.evaluate(()=>document.getElementById("tabBtnRegister")?.click());await new Promise(r=>setTimeout(r,800));
console.log(JSON.stringify(await p.evaluate(()=>{const btn=document.getElementById("btnLanjutStep2");const chain=[];let n=btn;while(n&&n!==document.documentElement){const s=getComputedStyle(n);if(/(auto|scroll)/.test(s.overflowY))chain.push({el:n.tagName+"."+String(n.className).slice(0,26),sh:n.scrollHeight,ch:n.clientHeight});n=n.parentElement;}
return{doc:{sh:document.documentElement.scrollHeight,ch:document.documentElement.clientHeight,bodyOverflow:getComputedStyle(document.body).overflowY},scrollables:chain,btnY:Math.round(btn.getBoundingClientRect().top),winY:scrollY};}),null,2));
await b.close();})().catch(e=>{console.error(e);process.exit(1)});
