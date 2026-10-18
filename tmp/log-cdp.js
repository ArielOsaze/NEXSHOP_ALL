const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
(async()=>{const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
const cdp=await p.createCDPSession();await cdp.send("Log.enable");
cdp.on("Log.entryAdded",({entry})=>{const t=entry.text||"";if(/Refused|Content Security|CSP|frame/i.test(t))console.log("LOG:",t.slice(0,220));});
await p.goto("https://nexshop.cloud/portal-reseller",{waitUntil:"networkidle2",timeout:60000});
await new Promise(r=>setTimeout(r,8000));
await b.close();})().catch(e=>{console.error(e);process.exit(1)});
