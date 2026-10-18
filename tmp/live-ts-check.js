const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
(async()=>{const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});
for(const url of ["https://nexshop.cloud/portal-reseller","https://nexshop.cloud/admin/login.html"]){
  const p=await b.newPage();const errs=[];
  p.on("pageerror",e=>errs.push(e.message));p.on("console",m=>{if(m.type()==="error")errs.push(m.text().slice(0,120));});
  await p.setViewport({width:1440,height:900});await p.goto(url,{waitUntil:"networkidle2"});await new Promise(r=>setTimeout(r,6000));
  const st=await p.evaluate(()=>{const w=document.querySelector("#resellerLoginTurnstile, #adminLoginTurnstile, .auth-turnstile");if(!w)return{ada:false};const r=w.getBoundingClientRect();return{ada:true,hidden:w.hidden,h:Math.round(r.height),w:Math.round(r.width),anak:w.childElementCount};});
  console.log(url,JSON.stringify(st),errs.length?("ERR:"+errs.slice(0,2).join(" | ")):"");
  await p.close();
}
await b.close();})().catch(e=>{console.error(e);process.exit(1)});
