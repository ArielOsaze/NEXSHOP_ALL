
const https=require("https");
https.get({hostname:"nexshop.cloud",path:"/api/topup/products",timeout:60000},(res)=>{
  let b=""; res.on("data",c=>b+=c);
  res.on("end",()=>{ require("fs").writeFileSync(process.argv[2], b); console.log("tersimpan", b.length); });
}).on("error",e=>{console.error(e);process.exit(1)});
