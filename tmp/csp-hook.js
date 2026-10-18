const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
(async()=>{const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
await p.evaluateOnNewDocument(()=>{
  window.__hs=[];
  const orig=document.createElement.bind(document);
  document.createElement=function(tag,...rest){ if(String(tag).toLowerCase()==="style"){ window.__hs.push(new Error("style dibuat").stack.split("\n").slice(1,5).join(" | ")); } return orig(tag,...rest); };
});
p.on("console",m=>{if(/Content Security Policy/.test(m.text()))console.log("CSP:",m.text().slice(0,90));});
await p.goto("https://nexshop.cloud/admin/dashboard.html",{waitUntil:"networkidle2"});await new Promise(r=>setTimeout(r,3500));
const hs=await p.evaluate(()=>window.__hs);
console.log(JSON.stringify(hs,null,1).slice(0,1200));
await b.close();})().catch(e=>{console.error(e);process.exit(1)});
