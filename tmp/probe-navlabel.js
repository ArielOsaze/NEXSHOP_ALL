const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
const {startPortalFixture}=require("C:/Users/ariel/Documents/NexShop 1.2/regtest/portal-reseller-fixture");
(async()=>{const f=await startPortalFixture();const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
await p.evaluateOnNewDocument(()=>{sessionStorage.setItem("nexshop-reseller-token","fixture-token");sessionStorage.setItem("nexshop-reseller-user",JSON.stringify({fullname:"Ariel Budi"}));});
await p.setViewport({width:1440,height:1000});await p.goto(f.base+"/portal-reseller",{waitUntil:"networkidle2"});await new Promise(r=>setTimeout(r,1500));
const cdp=await p.target().createCDPSession();await cdp.send("DOM.enable");await cdp.send("CSS.enable");
const {root}=await cdp.send("DOM.getDocument",{depth:-1});
const {nodeId}=await cdp.send("DOM.querySelector",{nodeId:root.nodeId,selector:".pr-navlabel"});
const m=await cdp.send("CSS.getMatchedStylesForNode",{nodeId});
const hits=[];
for(const r of (m.matchedCSSRules||[])){const st=r.rule.style;if(!st||!st.cssText)continue;const f=(st.cssProperties||[]).find(x=>x.name==='font-size');if(f)hits.push([(r.rule.selectorList&&r.rule.selectorList.text||'').slice(0,72),f.value,f.important]);}
console.log(JSON.stringify(hits.slice(-8),null,1));
console.log('computed:',await p.evaluate(()=>getComputedStyle(document.querySelector('.pr-navlabel')).fontSize));
await b.close();await new Promise(r=>f.server.close(r));})().catch(e=>{console.error(e);process.exit(1)});
