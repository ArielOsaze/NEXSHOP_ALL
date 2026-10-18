const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
const {startPortalFixture}=require("C:/Users/ariel/Documents/NexShop 1.2/regtest/portal-reseller-fixture");
(async()=>{const f=await startPortalFixture();const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
await p.evaluateOnNewDocument(()=>{sessionStorage.setItem("nexshop-reseller-token","fixture-token");sessionStorage.setItem("nexshop-reseller-user",JSON.stringify({fullname:"Ariel Budi",member_code:"M26001BQCNW46PT"}));});
await p.setViewport({width:390,height:844});await p.goto(f.base+"/portal-reseller",{waitUntil:"networkidle2"});await new Promise(r=>setTimeout(r,1500));
const cdp=await p.target().createCDPSession();await cdp.send("DOM.enable");await cdp.send("CSS.enable");
const {root}=await cdp.send("DOM.getDocument",{depth:-1});
const {nodeId}=await cdp.send("DOM.querySelector",{nodeId:root.nodeId,selector:"#sectionDashboard"});
const m=await cdp.send("CSS.getMatchedStylesForNode",{nodeId});
const out=[];
for(const r of m.matchedCSSRules||[]){const t=(r.rule.style.cssText||"");if(t.includes("grid"))out.push([r.rule.origin,(r.rule.selectorList&&r.rule.selectorList.text||"").slice(0,90),t.slice(0,120)]);}
console.log(JSON.stringify(out.slice(-12),null,1));
await b.close();await new Promise(r=>f.server.close(r));})().catch(e=>{console.error(e);process.exit(1)});
