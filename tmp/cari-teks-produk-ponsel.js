const http=require("http"),fs=require("fs"),path=require("path");
const puppeteer=require(path.join(__dirname,"..","node_modules","puppeteer-core"));
const FRONTEND=path.join(__dirname,"..","nexshop-frontend");
const OVERVIEW={reseller:{fullname:"Alya Reseller",email:"a@b.c",tier:"silver",balance:1250000},stats:{today:{count:12,amount:845000},yesterday:{count:9,amount:620000},this_month:{count:218,amount:15400000},last_month:{count:195,amount:13200000}},indicators:{},products:[],orders:[],news:[]};
const PRODUK=Array.from({length:8},(_,i)=>({id:i+1,name:["Mobile Legends 86 Diamonds","Free Fire 70 Diamonds","PUBG Mobile 60 UC","Genshin 60 Genesis","Valorant 420 Points","Honkai Star Rail 60","Roblox 400 Robux","Steam Wallet 60K"][i],category:["Mobile Legends","Free Fire","PUBG Mobile","Genshin Impact","Valorant","Honkai","Roblox","Steam"][i],price:[22000,9500,15000,16000,45000,16000,58000,62000][i],base_price:[21000,9000,14000,15000,43000,15000,56000,60000][i],stock:999,active:true}));
const srv=http.createServer((req,res)=>{const u=new URL(req.url,"http://127.0.0.1");
const j=(b)=>{res.writeHead(200,{"content-type":"application/json"});res.end(JSON.stringify(b));};
if(u.pathname==="/api/reseller/portal/overview")return j(OVERVIEW);
if(u.pathname==="/api/reseller/portal/products")return j({products:PRODUK,total_products:PRODUK.length});
if(u.pathname.startsWith("/api/"))return j({});
const c=u.pathname==="/portal-reseller"?"/portal-reseller.html":u.pathname;
const f=path.resolve(FRONTEND,"."+c);if(!fs.existsSync(f)){res.writeHead(404);return res.end("x");}
const e=path.extname(f);res.writeHead(200,{"content-type":e===".html"?"text/html":e===".css"?"text/css":"application/javascript"});res.end(fs.readFileSync(f));});
(async()=>{
await new Promise(r=>srv.listen(0,"127.0.0.1",r));
const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox","--disable-dev-shm-usage"]});
const p=await b.newPage();await p.setViewport({width:390,height:844});
await p.goto("http://127.0.0.1:"+srv.address().port+"/portal-reseller",{waitUntil:"domcontentloaded"});
await p.evaluate(()=>sessionStorage.setItem("nexshop-reseller-token","t"));
await p.reload({waitUntil:"networkidle0"});await new Promise(r=>setTimeout(r,2500));
await p.evaluate(()=>{if(window.showPortalDashboard)window.showPortalDashboard();});
await new Promise(r=>setTimeout(r,500));
await p.evaluate(()=>{if(window.switchConsoleView)window.switchConsoleView("view-products");});
await new Promise(r=>setTimeout(r,2000));
const r=await p.evaluate(()=>{
  const keluar=[];
  document.querySelectorAll("*").forEach(el=>{
    const cs=getComputedStyle(el);
    if(cs.display==="none"||cs.visibility==="hidden")return;
    if(el.children.length>0)return;
    if(el.scrollWidth>el.clientWidth+3&&el.clientWidth>20){
      const rect=el.getBoundingClientRect();
      keluar.push({tag:el.tagName.toLowerCase(),kelas:(el.className||"").toString().slice(0,44),
        teks:(el.textContent||"").replace(/\s+/g," ").trim().slice(0,60),
        perlu:el.scrollWidth,ada:el.clientWidth,kurang:el.scrollWidth-el.clientWidth,
        overflow:cs.overflow,textOverflow:cs.textOverflow,whiteSpace:cs.whiteSpace,
        lebar:Math.round(rect.width),kiri:Math.round(rect.left)});
    }
  });
  return keluar;
});
console.log("  TEKS TERPOTONG DI PRODUK (390px): "+r.length);
r.forEach(k=>{
  console.log("    ❌ <"+k.tag+" class=\""+k.kelas+"\">");
  console.log("       \""+k.teks+"\"");
  console.log("       perlu "+k.perlu+"px, ada "+k.ada+"px (kurang "+k.kurang+"px)  overflow="+k.overflow+" text-overflow="+k.textOverflow+" white-space="+k.whiteSpace);
});
await b.close();srv.close();
})();
