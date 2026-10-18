const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
const {startPortalFixture}=require("C:/Users/ariel/Documents/NexShop 1.2/regtest/portal-reseller-fixture");
(async()=>{const f=await startPortalFixture();const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
await p.evaluateOnNewDocument(()=>{sessionStorage.setItem("nexshop-reseller-token","fixture-token");sessionStorage.setItem("nexshop-reseller-user",JSON.stringify({fullname:"Ariel Budi"}));});
await p.setViewport({width:1440,height:900});await p.goto(f.base+"/portal-reseller",{waitUntil:"networkidle2"});await new Promise(r=>setTimeout(r,1500));
console.log(JSON.stringify(await p.evaluate(()=>{
  const out={loaded:false,rules:0,match:null,color:null,mask:null};
  for(const s of document.styleSheets){ if((s.href||"").includes("portal-kontras")){ out.loaded=true; try{ out.rules=s.cssRules.length; }catch(e){ out.rules=-1; } } }
  const el=document.querySelector(".tv-brand-sub");
  if(el){ out.match=el.matches("html:has(#sectionDashboard) body.rs-portal-page .tv-brand-sub"); out.color=getComputedStyle(el).color; }
  out.mask=!!document.querySelector("#sectionDashboard");
  return out;
})));
await b.close();await new Promise(r=>f.server.close(r));})().catch(e=>{console.error(e);process.exit(1)});
