const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
const {startPortalFixture}=require("C:/Users/ariel/Documents/NexShop 1.2/regtest/portal-reseller-fixture");
(async()=>{const f=await startPortalFixture();const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
await p.setViewport({width:390,height:844});await p.goto(f.base+"/portal-reseller",{waitUntil:"networkidle2"});
console.log(JSON.stringify(await p.evaluate(()=>{const found=[];for(const s of document.styleSheets){if(!(s.href||"").includes("portal-list"))continue;try{const walk=rs=>{for(const r of rs){if(r.cssRules)walk(r.cssRules);else if(r.cssText&&r.cssText.includes("tv-console-main"))found.push(r.cssText.slice(0,120));}};walk(s.cssRules);}catch(e){found.push("ERR "+e.message)}}return{found,n:found.length};}),null,2));
await b.close();await new Promise(r=>f.server.close(r));})().catch(e=>{console.error(e);process.exit(1)});
