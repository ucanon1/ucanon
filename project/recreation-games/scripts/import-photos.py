"""Batch Wikimedia metadata requests, then save attributed photographic assets."""
import importlib.util
import json
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

spec=importlib.util.spec_from_file_location('pictures',Path(__file__).with_name('import-pictures.py'))
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
ROOT=m.ROOT
rows=m.SOURCES['photos']
cache=ROOT/'assets/photos/metadata-cache.json'
metadata=json.loads(cache.read_text(encoding='utf-8')) if cache.exists() else {'leads':{},'files':{}}

def fetch(url):
    time.sleep(1.2)
    for attempt in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url,headers=m.HEADERS),timeout=45) as response:return response.read()
        except urllib.error.HTTPError as error:
            if error.code!=429 or attempt==2:raise
            delay=max(60,int(error.headers.get('Retry-After','60')))
            print('Wikimedia requested a pause:',delay,'seconds',flush=True)
            time.sleep(delay)

def api(domain,**params):
    params['format']='json'
    return json.loads(fetch('https://'+domain+'/w/api.php?'+urllib.parse.urlencode(params)))

def savecache():cache.write_text(json.dumps(metadata,ensure_ascii=False),encoding='utf-8')

todo=[r for r in rows if r['article'] not in metadata['leads']]
for offset in range(0,len(todo),20):
    batch=todo[offset:offset+20]
    data=api('en.wikipedia.org',action='query',titles='|'.join(r['article'] for r in batch),prop='pageimages',piprop='name',redirects=1)
    query=data.get('query',{}); aliases={i['from']:i['to'] for i in query.get('normalized',[])+query.get('redirects',[])}
    pages={p['title']:p for p in query.get('pages',{}).values()}
    for row in batch:
        title=row['article']
        for _ in range(5):title=aliases.get(title,title)
        metadata['leads'][row['article']]=pages.get(title,{}).get('pageimage')
    savecache();print('Article metadata:',len(metadata['leads']),flush=True)
names=list(dict.fromkeys(name for name in metadata['leads'].values() if name and name.replace('_',' ') not in metadata['files']))
for offset in range(0,len(names),20):
    batch=names[offset:offset+20]
    data=api('commons.wikimedia.org',action='query',titles='|'.join('File:'+n for n in batch),prop='imageinfo',iiprop='url|extmetadata',iiurlwidth=960)
    for page in data.get('query',{}).get('pages',{}).values():metadata['files'][page['title'].removeprefix('File:')]=page
    savecache();print('License metadata:',len(metadata['files']),flush=True)
done=[];missing=[]
for row in rows:
    source=ROOT/'assets/photos'/f"{row['key']}.source.json"
    if source.exists():done.append(json.loads(source.read_text(encoding='utf-8')));continue
    name=metadata['leads'].get(row['article']);page=metadata['files'].get((name or '').replace('_',' '),{})
    if not m.approved(page):missing.append({'key':row['key'],'file':name,'license':page.get('imageinfo',[{}])[0].get('extmetadata',{}).get('LicenseShortName',{}).get('value')});continue
    info=page['imageinfo'][0];meta=info['extmetadata'];url=info.get('thumburl',info['url'])
    suffix='.png' if urllib.parse.urlsplit(url).path.lower().endswith('.png') else '.jpg'
    data=fetch(url)
    if not(data.startswith(b'\xff\xd8')or data.startswith(b'\x89PNG')):missing.append({'key':row['key'],'reason':'format'});continue
    filename=row['key']+suffix;(ROOT/'assets/photos'/filename).write_bytes(data)
    item={'id':'photo-'+row['key'],'kind':'image','answer':row['answer'],'category':row['category'],'src':'./assets/photos/'+filename,'builtin':True,'modes':['pieces'],'source':info['descriptionurl'],'title':page['title'],'author':m.plain(meta.get('Artist',{}).get('value','')),'license':meta['LicenseShortName']['value'],'licenseUrl':meta.get('LicenseUrl',{}).get('value','https://commons.wikimedia.org/wiki/Commons:Public_domain'),'description':m.plain(meta.get('ImageDescription',{}).get('value',''))[:700]}
    source.write_text(json.dumps(item,ensure_ascii=False,indent=2),encoding='utf-8');done.append(item)
    if len(done)%10==0:print('Saved photos:',len(done),flush=True)
(ROOT/'js/photo-catalog.js').write_text('export const photoItems = '+json.dumps(done,ensure_ascii=False,indent=2)+';\n',encoding='utf-8')
(ROOT/'assets/photos/missing.json').write_text(json.dumps(missing,ensure_ascii=False,indent=2),encoding='utf-8')
print('Saved:',len(done),'Missing:',json.dumps(missing,ensure_ascii=True),flush=True)
