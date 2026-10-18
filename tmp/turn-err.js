const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
(async()=>{const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});const p=await b.newPage();
await p.setViewport({width:390,height:900});
await p.goto("https://nexshop.cloud/portal-reseller",{waitUntil:"networkidle2",timeout:60000});
await new Promise(r=>setTimeout(r,2500));
const res=await p.evaluate(()=>new Promise((resolve)=>{
  const d=document.createElement("div");d.id="probeTurn";d.style.cssText="position:fixed;left:-9999px;top:0;width:320px;height:80px";document.body.append(d);
  const out=[];
  try{
   const id=window.turnstile.render(d,{sitekey:"0x4AAAAAAEbiP26gqTeEPJvJ",theme:"light",size:"flexible",
     callback:t=>{out.push({cb:t?"token":"empty"});resolve({ok:true,out,html:d.innerHTML.slice(0,300)});},
     "error-callback":(code)=>{out.push({err:code});resolve({ok:false,code,out,html:d.innerHTML.slice(0,300)});},
     "timeout-callback":()=>out.push({timeout:true})});
   setTimeout(()=>resolve({ok:null,out,id,html:d.innerHTML.slice(0,300)}),9000);
  }catch(e){resolve({throw:String(e)});}
 }));
console.log(JSON.stringify(res,null,2));
await b.close();})().catch(e=>{console.error(e);process.exit(1)});
