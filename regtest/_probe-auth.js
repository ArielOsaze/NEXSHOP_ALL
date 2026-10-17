"use strict";
const path=require("path");
const puppeteer=require(path.join(__dirname,"..","node_modules","puppeteer-core"));
const {startPortalFixture}=require("./portal-reseller-fixture");
(async()=>{const f=await startPortalFixture();const b=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:true,args:["--no-sandbox"]});const p=await b.newPage();
await p.setViewport({width:1440,height:960});await p.goto(f.base+"/portal-reseller",{waitUntil:"networkidle2"});
await p.waitForSelector("#sectionAuth",{visible:true});
console.log(JSON.stringify(await p.evaluate(()=>{
 const h1=document.querySelector("#portalAuthHeadline"); const cs=h1?getComputedStyle(h1):null;
 const note=document.querySelector(".tv-auth-separation-note"); const ncs=note?getComputedStyle(note):null;
 const strong=note?note.querySelector("strong"):null;
 return {h1: h1?{text:h1.textContent.trim().slice(0,60),display:cs.display,color:cs.color,fill:cs.webkitTextFillColor,bg:cs.backgroundImage,fs:cs.fontSize,h:h1.getBoundingClientRect().height}:'none',
 note: note?{color:ncs.color,bg:ncs.backgroundColor}:null, strong: strong?{color:getComputedStyle(strong).color}:null,
 introH: document.querySelector('.tv-auth-intro')?.getBoundingClientRect().height};}),null,2));
await b.close();await new Promise(r=>f.server.close(r));})().catch(e=>{console.error(e);process.exit(1)});
