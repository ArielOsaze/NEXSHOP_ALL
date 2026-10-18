const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
const {startPortalFixture}=require("C:/Users/ariel/Documents/NexShop 1.2/regtest/portal-reseller-fixture");
(async()=>{const f=await startPortalFixture();const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
await p.setViewport({width:1440,height:1000});await p.goto(f.base+"/portal-reseller",{waitUntil:"networkidle2"});await p.waitForSelector("#sectionAuth",{visible:true});
await p.evaluate(()=>document.getElementById("tabBtnRegister")?.click());await new Promise(r=>setTimeout(r,600));
console.log(JSON.stringify(await p.evaluate(()=>{
 const lum=c=>{const [r,g,b]=c.map(v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)});return .2126*r+.7152*g+.0722*b};
 const parse=s=>(s.match(/[\d.]+/g)||[]).slice(0,3).map(Number);
 const bgOf=el=>{let n=el;while(n&&n!==document.documentElement){const s=getComputedStyle(n);const b=s.backgroundColor;if(b&&!b.includes('rgba(0, 0, 0, 0)')&&b!=='transparent')return parse(b);n=n.parentElement;}return [241,246,249];};
 const out=[];
 for(const el of document.querySelectorAll('#sectionAuth .reg-step-panel:not([hidden]) *')){
   if(el.children.length && !(el.textContent||'').trim()) continue;
   if(![...el.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())) continue;
   const s=getComputedStyle(el); if(s.display==='none'||s.visibility==='hidden'||+s.opacity===0) continue;
   const fg=s.webkitTextFillColor&&s.webkitTextFillColor!=='rgba(0, 0, 0, 0)'?parse(s.webkitTextFillColor):parse(s.color);
   const bg=bgOf(el); const L1=lum(fg),L2=lum(bg); const cr=(Math.max(L1,L2)+.05)/(Math.min(L1,L2)+.05);
   if(cr<4.6) out.push({cls:String(el.className).slice(0,44)||el.tagName,txt:(el.textContent||'').trim().slice(0,28),fg,cr:+cr.toFixed(2),bg});
 }
 return out;
}),null,2));
await b.close();await new Promise(r=>f.server.close(r));})().catch(e=>{console.error(e);process.exit(1)});
