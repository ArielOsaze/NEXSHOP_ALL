const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
(async()=>{const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
await p.setViewport({width:390,height:1000});await p.goto("https://nexshop.cloud/portal-reseller",{waitUntil:"networkidle2",timeout:60000});await p.waitForSelector("#sectionAuth",{visible:true});
await p.evaluate(()=>document.getElementById("tabBtnRegister")?.click());await new Promise(r=>setTimeout(r,900));
console.log(JSON.stringify(await p.evaluate(()=>{const s=document.querySelector(".reg-hidden-select");if(!s)return null;const chain=[];let n=s;while(n&&n!==document.documentElement){chain.push(n.tagName+(n.id?"#"+n.id:"")+(n.className&&typeof n.className==="string"?"."+n.className.split(" ").slice(0,3).join("."):""));n=n.parentElement;}
const cs=getComputedStyle(s);return{chain,w:Math.round(s.getBoundingClientRect().width),pos:cs.position,op:cs.opacity,clip:cs.clipPath,border:cs.borderTopWidth,matches:['.rs-portal-page .reg-hidden-select','.rs-portal-page:has(#sectionAuth:not([hidden])) #sectionAuth .reg-hidden-select'].map(q=>{try{return [q,s.matches(q)]}catch(e){return [q,'err']}})};}),null,2));
await b.close();})().catch(e=>{console.error(e);process.exit(1)});
