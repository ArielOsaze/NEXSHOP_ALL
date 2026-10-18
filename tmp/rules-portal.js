const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
(async()=>{
const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});
const p=await b.newPage();await p.setViewport({width:1440,height:900});
await p.goto("http://localhost:8899/portal-reseller.html",{waitUntil:"networkidle2"});await new Promise(r=>setTimeout(r,600));
const res=await p.evaluate(()=>{
  function walk(rules, el, test, sheet, hits){
    for(const r of rules){
      if(r.selectorText){
        let m=false; try{m=el.matches(r.selectorText)}catch(e){m=false}
        if(m){ const v=test(r.style); if(v) hits.push({f:(sheet.href||"inline").split("/").pop().split("?")[0],sel:r.selectorText.slice(0,130),v}); }
      } else if(r.cssRules){ walk(r.cssRules, el, test, sheet, hits); }
    }
  }
  const out={};
  const jobs={layout:[document.querySelector(".tv-auth-layout"),s=>s.gridTemplateColumns],h2:[document.querySelector(".pr-hero-welcome h2"),s=>s.color],card:[document.querySelector(".tv-auth-card"),s=>s.width]};
  for(const k in jobs){
    const [el,test]=jobs[k]; const hits=[];
    for(const sh of document.styleSheets){ let rs; try{rs=sh.cssRules}catch(e){continue} walk(rs,el,test,sh,hits); }
    out[k]=hits.slice(-5);
  }
  return out;
});
console.log(JSON.stringify(res,null,2));
await b.close();
})().catch(e=>{console.error(e);process.exit(1)});
