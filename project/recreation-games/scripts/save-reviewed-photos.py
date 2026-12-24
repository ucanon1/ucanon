"""Save explicitly selected, attributed photo candidates without editing their pixels."""
import importlib.util,json,time
from pathlib import Path
spec=importlib.util.spec_from_file_location('pictures',Path(__file__).with_name('import-pictures.py'));m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
cache=json.loads((Path.home()/'.local/share/recreation-games/photo-candidates.json').read_text(encoding='utf-8'))
chosen={'apple':0,'peach':0,'coconut':2,'garlic':0,'corn':0,'broccoli':4,'cabbage':3,'keyboard':4,'laptop':6,'elephant':1,'giraffe':1,'zebra':1,'sunflower':0,'cactus':4,'starfish':1,'ladder':0,'airplane':0,'door':0,'pot':4,'key':7,'kiwi':2,'turtle':4}
for key,index in chosen.items():
 row=next(r for r in m.SOURCES['photos']if r['key']==key);page=cache[key][index];info=page['imageinfo'][0];meta=info['extmetadata'];target=m.ROOT/'assets/photos'/f'{key}.source.json'
 if target.exists()and json.loads(target.read_text(encoding='utf-8'))['title']==page['title']:continue
 time.sleep(2);content=m.fetch(info.get('thumburl',info['url']))
 suffix='.jpg'if content.startswith(b'\xff\xd8')else'.png'if content.startswith(b'\x89PNG')else'.webp'if content[:4]==b'RIFF'else None
 if not suffix:raise ValueError('Unsupported photo '+key)
 filename=key+suffix;(m.ROOT/'assets/photos'/filename).write_bytes(content)
 item={'id':'photo-'+key,'kind':'image','answer':row['answer'],'category':row['category'],'src':'./assets/photos/'+filename,'builtin':True,'modes':['pieces'],'source':info['descriptionurl'],'title':page['title'],'author':m.plain(meta.get('Artist',{}).get('value','')),'license':meta['LicenseShortName']['value'],'licenseUrl':meta.get('LicenseUrl',{}).get('value','https://commons.wikimedia.org/wiki/Commons:Public_domain'),'description':m.plain(meta.get('ImageDescription',{}).get('value',''))[:700]}
 target.write_text(json.dumps(item,ensure_ascii=False,indent=2),encoding='utf-8');print('Saved',key,flush=True)
items=[json.loads((m.ROOT/'assets/photos'/f"{r['key']}.source.json").read_text(encoding='utf-8'))for r in m.SOURCES['photos']if(m.ROOT/'assets/photos'/f"{r['key']}.source.json").exists()]
(m.ROOT/'js/photo-catalog.js').write_text('export const photoItems = '+json.dumps(items,ensure_ascii=False,indent=2)+';\n',encoding='utf-8');print('TOTAL',len(items),flush=True)
