const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
(async()=>{const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
await p.setViewport({width:1440,height:900});
await p.goto("http://localhost:8899/portal-reseller.html",{waitUntil:"networkidle2",timeout:60000});await new Promise(r=>setTimeout(r,800));
console.log(JSON.stringify(await p.evaluate(()=>{
 const g=s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect();const c=getComputedStyle(e);return{x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height),pad:c.padding,margin:c.margin,maxW:c.maxWidth,disp:c.display,bg:c.backgroundColor,color:c.color,ta:c.textAlign}};
 return{sec:g("#sectionAuth"),layout:g(".tv-auth-layout"),card:g(".tv-auth-card"),intro:g(".tv-auth-intro"),note:g(".tv-auth-separation-note"),input:g("#loginEmail"),h2:g(".pr-hero-welcome h2"),bodyPad:getComputedStyle(document.body).padding};
}),null,2));
await b.close();})().catch(e=>{console.error(e);process.exit(1)});
