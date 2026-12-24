import importlib.util,json,time,urllib.parse,urllib.request
from pathlib import Path
spec=importlib.util.spec_from_file_location('pictures',Path(__file__).with_name('import-pictures.py'));m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
queries={'apple':'apple fruit on white background','peach':'peach fruit on white background','coconut':'coconut fruit brown','garlic':'garlic bulbs','corn':'corn cob maize','broccoli':'broccoli vegetable','cabbage':'cabbage vegetable','keyboard':'computer keyboard','laptop':'laptop computer','ladder':'wooden ladder','airplane':'airplane passenger airliner','elephant':'elephant animal','giraffe':'giraffe animal','zebra':'zebra animal','sunflower':'sunflower flower','cactus':'cactus plant','starfish':'starfish sea star'}
missing=json.loads((m.ROOT/'assets/photos/missing.json').read_text(encoding='utf-8'))
for entry in missing:
    key=entry['key']; row=next(r for r in m.SOURCES['photos']if r['key']==key);target=m.ROOT/'assets/photos'/f'{key}.source.json'
    if target.exists():continue
    time.sleep(2)
    data=m.api('commons.wikimedia.org',action='query',generator='search',gsrsearch=queries[key]+' filetype:bitmap -drawing -painting -diagram -collage -montage',gsrnamespace=6,gsrlimit=12,prop='imageinfo',iiprop='url|extmetadata',iiurlwidth=960)
    candidates=sorted(data.get('query',{}).get('pages',{}).values(),key=lambda p:p.get('index',99))
    page=next((p for p in candidates if m.approved(p)),None)
    if not page:print('MISSING',key,flush=True);continue
    info=page['imageinfo'][0];meta=info['extmetadata'];url=info.get('thumburl',info['url']);content=m.fetch(url)
    if content.startswith(b'\xff\xd8'):suffix='.jpg'
    elif content.startswith(b'\x89PNG'):suffix='.png'
    elif content[:4]==b'RIFF'and content[8:12]==b'WEBP':suffix='.webp'
    else:print('FORMAT',key,flush=True);continue
    filename=key+suffix;(m.ROOT/'assets/photos'/filename).write_bytes(content)
    item={'id':'photo-'+key,'kind':'image','answer':row['answer'],'category':row['category'],'src':'./assets/photos/'+filename,'builtin':True,'modes':['pieces'],'source':info['descriptionurl'],'title':page['title'],'author':m.plain(meta.get('Artist',{}).get('value','')),'license':meta['LicenseShortName']['value'],'licenseUrl':meta.get('LicenseUrl',{}).get('value','https://commons.wikimedia.org/wiki/Commons:Public_domain'),'description':m.plain(meta.get('ImageDescription',{}).get('value',''))[:700]}
    target.write_text(json.dumps(item,ensure_ascii=False,indent=2),encoding='utf-8');print('SAVED',key,page['title'].encode('ascii','replace').decode(),flush=True)
items=[json.loads((m.ROOT/'assets/photos'/f"{r['key']}.source.json").read_text(encoding='utf-8'))for r in m.SOURCES['photos']if(m.ROOT/'assets/photos'/f"{r['key']}.source.json").exists()]
(m.ROOT/'js/photo-catalog.js').write_text('export const photoItems = '+json.dumps(items,ensure_ascii=False,indent=2)+';\n',encoding='utf-8');print('TOTAL',len(items),flush=True)
