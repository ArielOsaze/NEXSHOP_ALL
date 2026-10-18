const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
const {startPortalFixture}=require("C:/Users/ariel/Documents/NexShop 1.2/regtest/portal-reseller-fixture");
(async()=>{const f=await startPortalFixture();const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
await p.evaluateOnNewDocument(()=>{sessionStorage.setItem("nexshop-reseller-token","fixture-token");sessionStorage.setItem("nexshop-reseller-user",JSON.stringify({fullname:"Ariel Budi"}));});
await p.setViewport({width:1440,height:900});await p.goto(f.base+"/portal-reseller",{waitUntil:"networkidle2"});await new Promise(r=>setTimeout(r,1500));
console.log(JSON.stringify(await p.evaluate(()=>{const sheets=[...document.styleSheets].map(s=>(s.href||"").split("/").pop()).filter(Boolean).filter(h=>h.includes("portal"));const el=document.querySelector(".tv-brand-name");return{sheets:sheets.slice(-4),brand:el?getComputedStyle(el).color:null};})));
const cdp=await p.target().createCDPSession();await cdp.send("DOM.enable");await cdp.send("CSS.enable");
const {root}=await cdp.send("DOM.getDocument",{depth:-1});
const {nodeId}=await cdp.send("DOM.querySelector",{nodeId:root.nodeId,selector:".tv-brand-name"});
const m=await cdp.send("CSS.getMatchedStylesForNode",{nodeId});
const hits=[];
for(const r of (m.matchedCSSRules||[])){const t=r.rule.style.cssText||"";if(t.includes("color")&&t.includes("rgb")){hits.push([(r.rule.selectorList&&r.rule.selectorList.text||"").slice(0,70), (r.rule.style.getPropertyValue("color")||""), r.rule.style.getPropertyPriority("color")]);}}
console.log(JSON.stringify(hits.slice(-8),null,1));
await b.close();await new Promise(r=>f.server.close(r));})().catch(e=>{console.error(e);process.exit(1)});
