const fs=require("fs"),path=require("path");
const ROOT=path.resolve(__dirname,"..");
const puppeteer=require(path.join(ROOT,"node_modules","puppeteer-core"));
const fixture=require(path.join(ROOT,"regtest","admin-redesign-fixture.js"));
const CHROME="C:/Program Files/Google/Chrome/Application/chrome.exe";
(async()=>{
  const {server,base}=await fixture.startFixtureServer({port:0,role:"admin"});
  const b=await puppeteer.launch({executablePath:CHROME,headless:"new",args:["--no-sandbox","--disable-dev-shm-usage"]});
  const p=await b.newPage();
  await p.setViewport({width:1440,height:900});
  await p.evaluateOnNewDocument(()=>{sessionStorage.setItem("nexshop-admin-token","fixture-only");sessionStorage.setItem("nexshop_admin_pin_trusted","1");});
  await p.goto(base+"/admin/dashboard.html",{waitUntil:"networkidle2",timeout:60000});
  await new Promise(r=>setTimeout(r,6000));
  const r=await p.evaluate(()=>{
    const ids=["statCatTotal","statCatActive","statCatInactive","statCatForeign","statSyncTime","statSyncFound","statSyncAdded","statSyncUpdated","statSyncForeign"];
    const keluar={};
    ids.forEach(id=>{ const el=document.getElementById(id); keluar[id]= el? (el.textContent||"").trim().slice(0,30) : "TIDAK ADA"; });
    // Apakah panel-panel itu terlihat?
    const panel={};
    ["statCatTotal","statSyncTime"].forEach(id=>{ const el=document.getElementById(id); if(el){ let a=el; for(let i=0;i<6&&a;i++){ if(a.classList&&a.classList.contains("stat-card")) break; a=a.parentElement;} const rr=a?a.getBoundingClientRect():null; panel[id]=rr?{lebar:Math.round(rr.width),tinggi:Math.round(rr.height),kiri:Math.round(rr.left),kanan:Math.round(rr.right)}:"?"; } });
    return {nilai:keluar, panel, layar:window.innerWidth};
  });
  console.log("  ══ NILAI YANG TERISI ══");
  Object.entries(r.nilai).forEach(([k,v])=>console.log("    "+k.padEnd(18)+": "+v));
  console.log("\n  ══ UKURAN PANEL ══");
  Object.entries(r.panel).forEach(([k,v])=>console.log("    "+k.padEnd(18)+": "+JSON.stringify(v)));
  await p.screenshot({path:"tmp/panel-stat.png"});
  await b.close(); server.close();
})().catch(e=>console.log("  ❌ "+e.message));
