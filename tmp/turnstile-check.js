(function(){
  var s=document.createElement("script");
  s.src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
  s.async=true;s.onload=function(){
    window.__token="";
    turnstile.render(document.getElementById("ts"),{
      sitekey:"0x4AAAAAAEbiP26gqTeEPJvJ", theme:"light", size:"flexible",
      callback:function(t){window.__token=t;document.title="OK:"+t.slice(0,12);},
      "error-callback":function(c){window.__err=c;document.title="ERR:"+c;}
    });
  };
  document.head.appendChild(s);
})();
