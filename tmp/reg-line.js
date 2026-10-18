const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
const {startPortalFixture}=require("C:/Users/ariel/Documents/NexShop 1.2/regtest/portal-reseller-fixture");
(async()=>{const f=await startPortalFixture();const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
await p.setViewport({width:390,height:1000});await p.goto(f.base+"/portal-reseller",{waitUntil:"networkidle2"});await p.waitForSelector("#sectionAuth",{visible:true});
await p.evaluate(()=>document.getElementById("tabBtnRegister")?.click());await new Promise(r=>setTimeout(r,500));
console.log(JSON.stringify(await p.evaluate(()=>{const out=[];for(const el of document.querySelectorAll("#regStep1, #regStep1 *")){const s=getComputedStyle(el);const r=el.getBoundingClientRect();if(r.height>2||r.width>2){const hasLine=(parseFloat(s.borderTopWidth)>0&&s.borderTopStyle!=="none")||(parseFloat(s.borderBottomWidth)>0&&s.borderBottomStyle!=="none")||s.backgroundImage!=="none"||s.boxShadow!=="none";if(hasLine&&r.width>250)out.push({tag:el.tagName,cls:String(el.className).slice(0,36),w:Math.round(r.width),h:Math.round(r.height),bt:s.borderTopWidth,bb:s.borderBottomWidth,bi:s.backgroundImage.slice(0,50),sh:s.boxShadow.slice(0,40),op:s.opacity,vis:s.visibility});}}
return out;}),null,2));
await b.close();await new Promise(r=>f.server.close(r));})().catch(e=>{console.error(e);process.exit(1)});
