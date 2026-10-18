const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
(async()=>{const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});
const urls=["https://nexshop.cloud/","https://nexshop.cloud/marketplace","https://nexshop.cloud/berita","https://nexshop.cloud/reseller","https://nexshop.cloud/portal-reseller","https://nexshop.cloud/admin/dashboard.html","https://nexshop.cloud/admin/login.html","https://nexshop.cloud/docs-reseller"];
for(const u of urls){const p=await b.newPage();const bad=[];p.on("console",m=>{const t=m.text();if(m.type()==="error"&&/Content Security Policy|violates/i.test(t))bad.push(t.slice(0,110));});
await p.goto(u,{waitUntil:"networkidle2"});await new Promise(r=>setTimeout(r,2500));
console.log(u, bad.length?("CSP! "+bad[0]):"ok");await p.close();}
await b.close();})().catch(e=>{console.error(e);process.exit(1)});
