process.chdir("/var/www/NEXSHOP_ALL/nexshop-backend");
const db=require("/var/www/NEXSHOP_ALL/nexshop-backend/config/db");
(async()=>{
 const {data}=await db.from("runtime_config").select("config").eq("id",1);
 const cfg=(data&&data[0]&&data[0].config)||{};
 const secret=String(cfg.TURNSTILE_SECRET_KEY||"");
 const sitekey=String(cfg.TURNSTILE_SITE_KEY||"");
 const body=new URLSearchParams({secret,response:"XXXX.DUMMY.TOKEN.XXX",remoteip:"203.0.113.9"});
 const r=await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify",{method:"POST",body});
 console.log("sitekey prefix",sitekey.slice(0,6),"secret prefix",secret.slice(0,3),"len",secret.length);
 console.log("siteverify",JSON.stringify(await r.json()));
})();
