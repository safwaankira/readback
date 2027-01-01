import sys,json,glob
from playwright.sync_api import sync_playwright
U=sys.argv[1]; fake=sys.argv[2]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-video-capture='+fake])
    c=b.new_context(viewport={'width':1280,'height':900},permissions=['camera','clipboard-write','clipboard-read']); g=c.new_page()
    g.on('console',lambda m:print('CONSOLE',m.text) if m.type=='error' else 0)
    g.goto(U); g.fill('#notice','Do not bring food.\nThe tour begins at noon.'); g.click('text=Sign it and read it back')
    g.wait_for_selector('#result .line',timeout=15000); g.wait_for_timeout(9000); g.screenshot(path='data/e-work.png')
    g.wait_for_selector('text=Copy link for readers',timeout=200000); print(g.inner_text('#result')); g.screenshot(path='data/e-done.png',full_page=True)
    href=g.get_attribute('text=See what readers get','href'); print(href)
    rb=g.query_selector('text=Record a person signing it')
    if rb:
        rb.click(); g.check('dialog input[type=checkbox]'); g.click('text=Turn on camera'); g.wait_for_timeout(1200); g.click('text=Start recording'); g.wait_for_timeout(4500); g.click('text=Stop recording'); g.wait_for_timeout(800); g.screenshot(path='data/e-rec.png'); g.click('text=Check this recording')
        g.wait_for_selector('text=Your recording: IRIS 5 read back',timeout=90000); print('REC',g.inner_text('#result'))
    r=c.new_page(); r.goto(U.rstrip('/')+href); r.wait_for_selector('.line'); r.click('text=This signing is wrong'); r.wait_for_timeout(1500); print('READER',r.inner_text('main')); r.screenshot(path='data/e-reader.png')
    g.click('text=Delete this notice'); g.wait_for_timeout(800); print(g.inner_text('#result')); r.reload(); r.wait_for_timeout(800); print(r.inner_text('main'))
