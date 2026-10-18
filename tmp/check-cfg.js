process.chdir("/var/www/NEXSHOP_ALL/nexshop-backend");
const db=require("/var/www/NEXSHOP_ALL/nexshop-backend/config/db");
(async()=>{
 const {data,error}=await db.from("runtime_config").select("config").eq("id",1);
 if(error){console.log("ERR",error.message);return}
 const cfg=(data&&data[0]&&data[0].config)||{};
 for(const k of Object.keys(cfg).filter(k=>k.startsWith("TURNSTILE"))){
   const v=String(cfg[k]??"");
   console.log(k, k.includes("SECRET")?`len=${v.length}`:v);
 }
 console.log("total keys",Object.keys(cfg).length);
})();
