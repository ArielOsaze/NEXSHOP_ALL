const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
(async()=>{const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});
for(const w of [390,1440]){const p=await b.newPage();await p.setViewport({width:w,height:1000});
await p.goto("https://nexshop.cloud/portal-reseller",{waitUntil:"networkidle2",timeout:60000});await p.waitForSelector("#sectionAuth",{visible:true});
await p.evaluate(()=>document.getElementById("tabBtnRegister")?.click());await new Promise(r=>setTimeout(r,1200));
const st=await p.evaluate(()=>{
 const lum=c=>{const [r,g,b]=c.map(v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)});return .2126*r+.7152*g+.0722*b};
 const parse=s=>(s.match(/[\d.]+/g)||[]).slice(0,3).map(Number);
 const bgOf=el=>{let n=el;while(n&&n!==document.documentElement){const s=getComputedStyle(n);const b=s.backgroundColor;if(b&&b!=='rgba(0, 0, 0, 0)'&&b!=='transparent')return parse(b);n=n.parentElement;}return [241,246,249];};
 const low=[];for(const el of document.querySelectorAll('#regStep1 *')){if(![...el.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()))continue;const s=getComputedStyle(el);if(s.display==='none'||s.visibility==='hidden')continue;const fg=s.webkitTextFillColor!=='rgba(0, 0, 0, 0)'?parse(s.webkitTextFillColor):parse(s.color);const bg=bgOf(el);const L1=lum(fg),L2=lum(bg);const cr=(Math.max(L1,L2)+.05)/(Math.min(L1,L2)+.05);if(cr<4.5)low.push({c:String(el.className).slice(0,30),t:(el.textContent||'').trim().slice(0,20),cr:+cr.toFixed(2)});}
 const lab=document.querySelector("#regStep1 .reg-step.is-active .reg-step-label")||document.querySelector(".reg-step .reg-step-label");
 const sel=document.querySelector(".reg-hidden-select");
 return{theme:document.documentElement.getAttribute("data-theme"),ov:document.documentElement.scrollWidth-innerWidth,low:low.slice(0,8),label:lab?{color:getComputedStyle(lab).color,fill:getComputedStyle(lab).webkitTextFillColor}:null,selW:sel?Math.round(sel.getBoundingClientRect().width):null,stepY:Math.round(document.querySelector(".reg-steps").getBoundingClientRect().top)};});
 console.log(w,JSON.stringify(st));
 await p.screenshot({path:`C:/Users/ariel/Documents/NexShop 1.2/tmp/live-reg-${w}.png`,fullPage:false});await p.close();}
await b.close();})().catch(e=>{console.error(e);process.exit(1)});
