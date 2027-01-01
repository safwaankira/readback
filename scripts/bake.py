import json,urllib.request,time,shutil,sys
def call(p,b=None): return json.load(urllib.request.urlopen(urllib.request.Request('http://localhost:8080'+p,data=json.dumps(b).encode() if b else None,headers={'Content-Type':'application/json'})))
S={'about':chr(10).join(['Avatars make mistakes.','We check the signing before you see it.','We check every number and every day.','If the number is wrong, we do not show the video.','Deaf people can tell us if the signing is wrong.','You can write a notice and check it now.'])}
ids={k:call('/api/notices',{'text':v})['id'] for k,v in S.items()}
while True:
    ns={k:call('/api/notices/'+i) for k,i in ids.items()}
    if not any(l['state']=='working' for n in ns.values() for l in n['lines']): break
    time.sleep(2)
for k,n in ns.items():
    n['id']=k
    for l in n['lines']:
        print(k,l['state'],l['text'],[t.get('read') or t.get('error') for t in l['tries']])
        for t in l['tries']:
            if t.get('clip'):
                f=t['clip'].split('/')[-1]; shutil.copy('data/clips/'+f,'public/examples/'+f); t['clip']='/examples/'+f
        if l.get('clip'): l['clip']='/examples/'+l['clip'].split('/')[-1]
    json.dump(n,open(f'public/examples/{k}.json','w'))
