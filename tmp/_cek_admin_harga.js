
const path=require("path"),Module=require("module");
const BACKEND=path.join("C:","Users","ariel","Documents","NexShop 1.2","nexshop-backend");
const PRODUK=[{id:1,kode_produk:"ML86",nama:"ML 86",kategori:"Gaming",harga_beli:20000,harga_jual:25000,is_active:true,sort_order:0,butuh_server_id:false,source_status:"active",source_operator_name:"ML",source_jenis_name:"ML ID",source_format_form:"[]",target_kind:"player_id",checkout_contract:{}}];
function buatSupabase(){function q(t){const o={_m:0,_a:999,select(){return o},eq(){return o},neq(){return o},in(){return o},order(){return o},limit(){return o},gte(){return o},lte(){return o},ilike(){return o},or(){return o},not(){return o},is(){return o},range(a,b){o._m=a;o._a=b;return o},single:async()=>({data:PRODUK[0],error:null}),maybeSingle:async()=>({data:PRODUK[0],error:null}),then(r){let d=t==="topup_products"?PRODUK.slice(o._m,o._a+1):[];return Promise.resolve(r({data:d,error:null}))}};return o}return {from:q,rpc:async()=>({data:null,error:null}),auth:{getUser:async()=>({data:{user:null},error:null})}}}
const asli=Module.prototype.require;
Module.prototype.require=function(n){if(/config\/db$/.test(n)||n==="./db"||n==="../config/db")return buatSupabase();return asli.apply(this,arguments)};
const c=require(path.join(BACKEND,"controllers","topupController"));
(async()=>{
  const res={_s:200,_j:null,status(x){res._s=x;return res},json(b){res._j=b;return res},setHeader(){return res},end(){return res}};
  await c.getAllProductsAdmin({user:{id:1,role:"admin"},query:{},params:{},body:{}},res);
  const arr=res._j?.data||[];
  console.log("HTTP",res._s,"jumlah",arr.length);
  console.log("KUNCI:",Object.keys(arr[0]||{}).join(", "));
  console.log("harga_beli =",arr[0]?.harga_beli);
  console.log("harga_jual =",arr[0]?.harga_jual);
})();
