const fs=require("fs"),path=require("path"),http=require("http");
const puppeteer=require(path.join(__dirname,"..","..","nexshop-backend","node_modules","puppeteer-core"));
const chrome=["C:\Program Files\Google\Chrome\Application\chrome.exe"].find(fs.existsSync);
const FRONTEND=path.join(__dirname,"..","..","nexshop-frontend");
const CSP=["default-src 'self'","script-src 'self' https://cdn.jsdelivr.net https://cdnjs.cloudflare.com","script-src-attr 'none'","style-src-elem 'self' https://cdn.jsdelivr.net https://cdnjs.cloudflare.com 'unsafe-inline'","style-src-attr 'none'","font-src 'self' data: https://cdn.jsdelivr.net https://cdnjs.cloudflare.com","img-src 'self' data:","connect-src 'self'","object-src 'none'"].join("; ");
const MOCK={"/settings/me":{id:"u1",fullname:"Ariel Admin",role:"admin"},"/settings/security-pin":{configured:true},"/notifications":{notifications:[],unread:0},"/admin/stats/system-health":{status:"online",memory:{heap_used_mb:42},node_version:"v20.11.0",uptime_seconds:7200,database:{latency_ms:12}},"/admin/stats/overview":{total_revenue:1000,revenue_series:[]},"/products":[],"/orders":[]};
(async()=>{
  const s=http.createServer((req,res)=>{const u=new URL(req.url,"http://l");
    if(u.pathname.startsWith("/api/")){const p=u.pathname.replace(/^\/api/,"");const h=Object.keys(MOCK).find(k=>p===k||p.startsWith(k));
      res.writeHead(200,{"Content-Type":"application/json"});return res.end(JSON.stringify(h?MOCK[h]:{success:true,data:[],items:[]}));}
    let f=decodeURIComponent(u.pathname); if(f==="/admin/dashboard")f="/admin/dashboard.html";
    const full=path.join(FRONTEND,f); if(!fs.existsSync(full)||fs.statSync(full).isDirectory())return res.writeHead(404).end();
    const e=path.extname(full); const t={".html":"text/html; charset=utf-8",".css":"text/css",".js":"text/javascript",".webp":"image/webp",".png":"image/png",".ico":"image/x-icon",".svg":"image/svg+xml",".woff2":"font/woff2",".woff":"font/woff",".ttf":"font/ttf"};
    const hdr={"Content-Type":t[e]||"application/octet-stream"}; if(e===".html")hdr["Content-Security-Policy"]=CSP;
    res.writeHead(200,hdr).end(fs.readFileSync(full));});
  await new Promise(r=>s.listen(3000,r));
  const b=await puppeteer.launch({headless:true,executablePath:chrome,args:["--no-sandbox","--disable-dev-shm-usage"]});
  const p=await b.newPage(); await p.setViewport({width:1440,height:1000,deviceScaleFactor:2});
  await p.goto("http://localhost:3000/admin/dashboard",{waitUntil:"domcontentloaded"});
  await p.evaluate(()=>{sessionStorage.setItem("nexshop-admin-token","mock");sessionStorage.setItem("nexshop_admin_pin_trusted","1");sessionStorage.setItem("nexshop_admin_last_activity",String(Date.now()));});
  await p.goto("http://localhost:3000/admin/dashboard",{waitUntil:"networkidle2",timeout:90000});
  await new Promise(r=>setTimeout(r,2500));
  const box=await p.evaluate(()=>{const g=id=>{const e=document.getElementById(id);if(!e)return null;const r=e.getBoundingClientRect();
    return {x:Math.round(r.left),y:Math.round(r.top),w:Math.round(r.width),h:Math.round(r.height)};};
    const bar=document.querySelector(".admin-topbar").getBoundingClientRect();
    return {theme:g("themeToggle"),bell:g("notifBell"),bar:{x:0,y:Math.round(bar.top),w:1440,h:Math.round(bar.height)}};});
  console.log(JSON.stringify(box));
  await b.close(); s.close();
})().catch(e=>{console.error(e);process.exit(1)});
