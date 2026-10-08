const http=require("http"),fs=require("fs"),path=require("path");
const puppeteer=require(path.join(__dirname,"..","node_modules","puppeteer-core"));
const FRONTEND=path.join(__dirname,"..","nexshop-frontend");
const srv=http.createServer((req,res)=>{const u=new URL(req.url,"http://127.0.0.1");
const j=(b,s=200)=>{res.writeHead(s,{"content-type":"application/json"});res.end(JSON.stringify(b));};
console.log("    PERMINTAAN: "+req.method+" "+u.pathname);
if(u.pathname==="/api/reseller/portal/overview")return j({reseller:{fullname:"A",email:"a@b.c",tier:"silver",balance:1250000},stats:{today:{count:12,amount:845000},yesterday:{count:9,amount:620000},this_month:{count:218,amount:15400000},last_month:{count:195,amount:13200000}},indicators:{},products:[],orders:[],news:[]});
if(u.pathname==="/reseller/tiers"||u.pathname==="/api/reseller/tiers")return j([{code:"silver",label:"Silver",discount_percent:2,eligibility:{requirement:"Belum ada minimum."}},{code:"gold",label:"Gold",discount_percent:3.5,eligibility:{requirement:"Min Rp50jt."}},{code:"platinum",label:"Platinum",discount_percent:5,eligibility:{requirement:"Di atas Rp100jt."}}]);
if(u.pathname.startsWith("/api/"))return j({});
const c=u.pathname==="/portal-reseller"?"/portal-reseller.html":u.pathname;
const f=path.resolve(FRONTEND,"."+c);if(!fs.existsSync(f)){res.writeHead(404);return res.end("x");}
const e=path.extname(f);res.writeHead(200,{"content-type":e===".html"?"text/html":e===".css"?"text/css":"application/javascript"});res.end(fs.readFileSync(f));});
(async()=>{
await new Promise(r=>srv.listen(0,"127.0.0.1",r));
const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox","--disable-dev-shm-usage"]});
const p=await b.newPage();await p.setViewport({width:1440,height:900});
await p.goto("http://127.0.0.1:"+srv.address().port+"/portal-reseller",{waitUntil:"domcontentloaded"});
await p.evaluate(()=>sessionStorage.setItem("nexshop-reseller-token","t"));
await p.reload({waitUntil:"networkidle0"});await new Promise(r=>setTimeout(r,2500));
await p.evaluate(()=>{if(window.showPortalDashboard)window.showPortalDashboard();});
await new Promise(r=>setTimeout(r,500));
await p.evaluate(()=>{if(window.switchConsoleView)window.switchConsoleView("view-tiers");});
await new Promise(r=>setTimeout(r,2500));
const r=await p.evaluate(()=>{
  const g=document.getElementById("tvTierGrid");
  return {adaGrid:!!g,isiHTML:g?g.innerHTML.slice(0,200):"(tidak ada #tvTierGrid)",
    jumlahAnak:g?g.children.length:0,teks:g?g.textContent.replace(/\s+/g," ").trim().slice(0,120):""};
});
console.log("\n  #tvTierGrid ada: "+r.adaGrid);
console.log("  jumlah anak: "+r.jumlahAnak);
console.log("  teks: \""+r.teks+"\"");
console.log("  html awal: "+r.isiHTML.slice(0,140));
await b.close();srv.close();
})();
