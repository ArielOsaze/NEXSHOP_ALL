const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
(async()=>{const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});
for(const w of [390,1440]){const p=await b.newPage();await p.setViewport({width:w,height:900});
await p.goto("https://nexshop.cloud/portal-reseller",{waitUntil:"networkidle2",timeout:60000});await p.waitForSelector("#sectionAuth",{visible:true});
await p.evaluate(()=>document.getElementById("tabBtnRegister")?.click());await new Promise(r=>setTimeout(r,900));
const st=await p.evaluate(()=>{
 const lum=c=>{const [r,g,bl]=c.map(v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)});return .2126*r+.7152*g+.0722*bl};
 const parse=s=>(s.match(/[\d.]+/g)||[]).slice(0,3).map(Number);
 const bgOf=el=>{let n=el;while(n&&n!==document.documentElement){const s=getComputedStyle(n);const b=s.backgroundColor;if(b&&b!=='rgba(0, 0, 0, 0)'&&b!=='transparent')return parse(b);n=n.parentElement;}return [241,246,249];};
 const low=[];for(const el of document.querySelectorAll('#regStep1 *')){if(![...el.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()))continue;const s=getComputedStyle(el);if(s.display==='none'||s.visibility==='hidden')continue;const fg=s.webkitTextFillColor!=='rgba(0, 0, 0, 0)'?parse(s.webkitTextFillColor):parse(s.color);const bg=bgOf(el);const L1=lum(fg),L2=lum(bg);const cr=(Math.max(L1,L2)+.05)/(Math.min(L1,L2)+.05);if(cr<4.5)low.push({c:String(el.className).slice(0,26),cr:+cr.toFixed(2)});}
 const lab=document.querySelector("#regStep1 .reg-step.is-active .reg-step-label");
 const sel=document.querySelector(".reg-hidden-select");const cs=sel?getComputedStyle(sel):null;
 const tab=[...document.querySelectorAll(".tv-auth-tab")].filter(t=>!t.classList.contains("active"))[0];
 const primary=document.querySelector(".nexshop-cookie-button--primary");
 return{theme:document.documentElement.getAttribute("data-theme"),ov:document.documentElement.scrollWidth-innerWidth,low:low.slice(0,6),
  step:lab?getComputedStyle(lab).color:null, selHidden:cs?[cs.position,cs.opacity,cs.clipPath]:null,
  tabInactive:tab?getComputedStyle(tab).color:null, cookiePrimary:primary?getComputedStyle(primary).backgroundColor:null,
  meterW:getComputedStyle(document.querySelector(".pw-strength-bar i")).width};});
 console.log(w,JSON.stringify(st));
 await p.screenshot({path:`C:/Users/ariel/Documents/NexShop 1.2/tmp/live-qa-${w}.png`});
 await p.evaluate(()=>document.querySelector('[data-cookie-choice="all"]')?.click());await new Promise(r=>setTimeout(r,300));
 await p.evaluate(()=>document.querySelectorAll(".channel-card")[0].click());await new Promise(r=>setTimeout(r,250));
 console.log(w,'error after select',await p.evaluate(()=>{const e=document.getElementById("channelError");return[e.hidden,getComputedStyle(e).display];}));
 await p.close();}
await b.close();})().catch(e=>{console.error(e);process.exit(1)});
