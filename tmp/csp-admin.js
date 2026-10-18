const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
(async()=>{const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
p.on("console",m=>{if(m.type()==="error")console.log("ERR:",m.text().slice(0,160));});
await p.goto("https://nexshop.cloud/admin/dashboard.html",{waitUntil:"networkidle2"});await new Promise(r=>setTimeout(r,3000));
const info=await p.evaluate(()=>({styles:[...document.querySelectorAll("style")].map(s=>[s.textContent.slice(0,60),s.getAttribute("data-csp-style")||s.id||""]).slice(0,8),links:[...document.querySelectorAll('link[rel=stylesheet]')].length}));
console.log(JSON.stringify(info,null,1));
await b.close();})().catch(e=>{console.error(e);process.exit(1)});
