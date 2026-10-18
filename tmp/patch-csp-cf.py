import io,sys
p='/etc/nginx/sites-available/nexshop'
s=open(p,encoding='utf-8').read()
orig=s
s=s.replace("connect-src 'self' https://nexshop.cloud https://challenges.cloudflare.com",
            "connect-src 'self' https://nexshop.cloud https://challenges.cloudflare.com https://*.challenges.cloudflare.com")
s=s.replace("frame-src https://challenges.cloudflare.com;",
            "frame-src https://challenges.cloudflare.com https://*.challenges.cloudflare.com;")
s=s.replace("script-src 'self' https://cdn.jsdelivr.net https://cdnjs.cloudflare.com https://challenges.cloudflare.com",
            "script-src 'self' https://cdn.jsdelivr.net https://cdnjs.cloudflare.com https://challenges.cloudflare.com https://*.challenges.cloudflare.com")
if s==orig: print('NO CHANGE'); sys.exit(1)
open(p,'w',encoding='utf-8').write(s)
print('PATCHED')
