import sys
paths=['/etc/nginx/sites-available/nexshop']
for p in paths:
    s=open(p,encoding='utf-8').read()
    n=s.count("style-src-attr 'none'")
    s=s.replace("style-src-attr 'none'","style-src-attr 'unsafe-inline'")
    open(p,'w',encoding='utf-8').write(s)
    print(p,'replaced',n)
