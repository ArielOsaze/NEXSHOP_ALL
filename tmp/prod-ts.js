const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
(async()=>{const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});
for(const [url,name] of [["https://nexshop.cloud/portal-reseller","portal"],["https://nexshop.cloud/admin/login","admin"]]){
 const p=await b.newPage();await p.setViewport({width:1440,height:900});
 await p.goto(url,{waitUntil:"networkidle2",timeout:60000});await new Promise(r=>setTimeout(r,14000));
 console.log(name,JSON.stringify(await p.evaluate(()=>{const id=document.getElementById("resellerLoginTurnstile")?"resellerLoginTurnstile":"adminLoginTurnstile";const w=document.getElementById(id);const st=document.getElementById(id+"Status");return{hidden:w.hidden,h:Math.round(w.getBoundingClientRect().height),kids:w.childElementCount,status:st.textContent.trim().slice(0,70),disp:getComputedStyle(st).display};})));
 await p.screenshot({path:`C:/Users/ariel/Documents/NexShop 1.2/tmp/prod2-${name}.png`});await p.close();
}
await b.close();})().catch(e=>{console.error(e);process.exit(1)});
