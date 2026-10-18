const puppeteer=require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
const CEK = () => {
    function latar(el){let e=el;while(e&&e.nodeType===1){const c=getComputedStyle(e);const g=c.backgroundImage||"";if(g&&g!=="none"){const m=g.match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)/);if(m)return[+m[1],+m[2],+m[3]];}const bg=c.backgroundColor||"";const m2=bg.match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/);if(m2&&(m2[4]===undefined||+m2[4]>0.5))return[+m2[1],+m2[2],+m2[3]];e=e.parentElement;}return[255,255,255];}
    function lum(r){return r.map(v=>{const c=v/255;return c<=0.03928?c/12.92:Math.pow((c+0.055)/1.055,2.4);}).reduce((a,v,i)=>a+v*[0.2126,0.7152,0.0722][i],0);}
    function rasio(a,b){const la=lum(a),lb=lum(b);return (Math.max(la,lb)+0.05)/(Math.min(la,lb)+0.05);}
    const out=[];const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);const seen=new Set();
    while(w.nextNode()){const n=w.currentNode;const t=(n.textContent||"").trim();if(!t)continue;const el=n.parentElement;if(!el||seen.has(el))continue;const c=getComputedStyle(el);if(c.display==="none"||c.visibility==="hidden"||+c.opacity<0.5)continue;const r=el.getBoundingClientRect();if(r.width<4||r.height<4)continue;const m=c.color.match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)/);if(!m)continue;const depan=[+m[1],+m[2],+m[3]];const belakang=latar(el);const uk=parseFloat(c.fontSize)||14;const tb=+c.fontWeight||400;const besar=uk>=24||(uk>=18.66&&tb>=700);const amb=besar?3:4.5;const v=rasio(depan,belakang);if(v<amb)out.push({teks:t.slice(0,30),warna:c.color,latar:belakang.join(","),rasio:+v.toFixed(2)});seen.add(el);}
    return out;
};
(async()=>{const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:"new",args:["--no-sandbox"]});
for(const [nama,url,force] of [["login","https://nexshop.cloud/portal-reseller",false],["dashboard(login)","https://nexshop.cloud/portal-reseller",true]]){
  const p=await b.newPage();await p.setViewport({width:1440,height:1000});
  await p.goto(url,{waitUntil:"networkidle2"});await new Promise(r=>setTimeout(r,4000));
  await p.evaluate(()=>document.querySelector('[data-cookie-choice="all"]')?.click());
  if(force){await p.evaluate(()=>{const a=document.getElementById("sectionAuth");if(a)a.hidden=true;const d=document.getElementById("sectionDashboard");if(d){d.hidden=false;d.style.setProperty("display","grid","important");}});await new Promise(r=>setTimeout(r,2500));}
  const gagal=await p.evaluate(CEK);
  console.log(nama,"gagal:",gagal.length, JSON.stringify(gagal.slice(0,5)));
  await p.close();
}
await b.close();})().catch(e=>{console.error(e);process.exit(1)});
