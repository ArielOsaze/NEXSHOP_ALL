const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
const {startPortalFixture}=require("C:/Users/ariel/Documents/NexShop 1.2/regtest/portal-reseller-fixture");
(async()=>{const f=await startPortalFixture();const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
await p.setViewport({width:390,height:900});await p.goto(f.base+"/portal-reseller",{waitUntil:"networkidle2"});await p.waitForSelector("#sectionAuth",{visible:true});
await p.evaluate(()=>document.getElementById("tabBtnRegister")?.click());await new Promise(r=>setTimeout(r,500));
console.log(JSON.stringify(await p.evaluate(()=>{const card=document.querySelector("#sectionAuth .tv-auth-card")||document.querySelector("#sectionAuth form");const cw=card.getBoundingClientRect().width;
const out=[];for(const el of document.querySelectorAll("#regStep1 *")){const s=getComputedStyle(el);const r=el.getBoundingClientRect();const w=s.borderTopWidth!=="0px"||s.borderBottomWidth!=="0px"||s.backgroundImage!=="none";if(!w)continue;if(r.width>cw+1)out.push({cls:String(el.className).slice(0,40)||el.tagName,w:Math.round(r.width),bt:s.borderTopWidth,bb:s.borderBottomWidth,bi:s.backgroundImage.slice(0,60)});}
return{card:Math.round(cw),out:out.slice(0,10),btn:(()=>{const bt=document.querySelector("#btnLanjutStep2");const s=getComputedStyle(bt);return{disp:s.display,justify:s.justifyContent,gap:s.gap,svgW:getComputedStyle(bt.querySelector("svg")).width};})()};}),null,2));
await b.close();await new Promise(r=>f.server.close(r));})().catch(e=>{console.error(e);process.exit(1)});
