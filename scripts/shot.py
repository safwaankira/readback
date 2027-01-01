import sys
from playwright.sync_api import sync_playwright
U=sys.argv[1] if len(sys.argv)>1 else 'http://localhost:8080'
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--autoplay-policy=no-user-gesture-required'])
    for n,w,h in[('d',1440,900),('m',390,844)]:
        g=b.new_page(viewport={'width':w,'height':h}); g.on('console',lambda m:print(m.type,m.text) if m.type=='error' else 0)
        g.goto(U+'/'); g.wait_for_timeout(2500); g.screenshot(path=f'data/s-{n}-home.png',full_page=n=='m')
        if n=='d': g.screenshot(path='data/s-d-full.png',full_page=True)
        g.goto(U+'/n/sample'); g.wait_for_timeout(1500); g.screenshot(path=f'data/s-{n}-read.png')
        g.goto(U+'/results'); g.wait_for_timeout(1000); g.screenshot(path=f'data/s-{n}-res.png')
        print(n,g.evaluate('document.documentElement.scrollWidth'))
