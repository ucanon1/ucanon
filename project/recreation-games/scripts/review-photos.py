"""Collect licensed candidates for visual photo review; do not overwrite approved assets."""
import importlib.util,json,time,urllib.error
from pathlib import Path
spec=importlib.util.spec_from_file_location('pictures',Path(__file__).with_name('import-pictures.py'));m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
queries={'airplane':'intitle:"Airbus A320"','door':'intitle:"Wooden door"','pot':'intitle:"Cooking pot"','key':'intitle:Keys'}
cache=Path.home()/'.local/share/recreation-games/photo-candidates.json'
all=json.loads(cache.read_text(encoding='utf-8'))if cache.exists()else{}
for key,query in queries.items():
 if key not in all:
  time.sleep(10)
  data=m.api('commons.wikimedia.org',action='query',generator='search',gsrsearch=query+' filetype:bitmap',gsrnamespace=6,gsrlimit=8,prop='imageinfo',iiprop='url|extmetadata',iiurlwidth=960)
  all[key]=[p for p in sorted(data.get('query',{}).get('pages',{}).values(),key=lambda p:p.get('index',99))if m.approved(p)]
  cache.write_text(json.dumps(all,ensure_ascii=False),encoding='utf-8')
 print(key,[(i,p['title'])for i,p in enumerate(all[key])],flush=True)
