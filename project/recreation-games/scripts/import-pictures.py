"""Import openly licensed pictures; preserve attribution alongside each asset."""
import concurrent.futures
import html
import json
import re
import time
import urllib.parse
import urllib.request
import urllib.error
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCES = json.loads((ROOT / 'assets/picture-sources.json').read_text(encoding='utf-8'))
HEADERS = {'User-Agent': 'MoyeoraEducationalQuiz/1.0 (photo attribution retained; noncommercial classroom game)'}

def fetch(url):
    for attempt in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=HEADERS), timeout=45) as r:
                return r.read()
        except Exception as error:
            if attempt == 2: raise
            time.sleep(65 if isinstance(error,urllib.error.HTTPError) and error.code==429 else 3 + attempt*3)

def api(domain, **params):
    params.update(format='json')
    return json.loads(fetch('https://' + domain + '/w/api.php?' + urllib.parse.urlencode(params)))

def plain(value):
    return re.sub(r'\s+', ' ', html.unescape(re.sub('<[^>]+>', '', value))).strip()

def approved(page):
    if not page.get('imageinfo'): return False
    info = page['imageinfo'][0]
    meta = info.get('extmetadata', {})
    license = meta.get('LicenseShortName', {}).get('value', '')
    description = plain(meta.get('ImageDescription', {}).get('value', ''))
    if not re.search(r'\.(jpe?g|png|webp)$', page['title'], re.I): return False
    if not re.search(r'CC BY|CC0|Public domain', license, re.I): return False
    if re.search(r'diagram|engraving|illustration|drawing|painting|collage|montage|mosaic|Woodwill|Köhler|Koehler', page['title'], re.I): return False
    if re.search(r'botanical illustrations|scientific illustrations|botanical drawings|paintings of|engravings of',meta.get('Categories',{}).get('value',''),re.I): return False
    if re.search(r'^(a |an |the )?(diagram|illustration|drawing|painting)\b', description, re.I): return False
    return True

def photo(row):
    cache = ROOT / 'assets/photos' / (row['key'] + '.source.json')
    if cache.exists(): return json.loads(cache.read_text(encoding='utf-8'))
    lead = api('en.wikipedia.org', action='query', titles=row['article'], prop='pageimages', piprop='name', redirects=1)
    names = [p['pageimage'] for p in lead.get('query', {}).get('pages', {}).values() if p.get('pageimage')]
    page = None
    if names:
        data = api('commons.wikimedia.org', action='query', titles='File:' + names[0], prop='imageinfo', iiprop='url|extmetadata', iiurlwidth=960)
        page = next((p for p in data.get('query', {}).get('pages', {}).values() if approved(p)), None)
    if not page:
        data = api('commons.wikimedia.org', action='query', generator='search', gsrsearch='intitle:"' + row['article'].split(' (')[0] + '" filetype:bitmap -drawing -painting -diagram -icon', gsrnamespace=6, gsrlimit=12, prop='imageinfo', iiprop='url|extmetadata', iiurlwidth=960)
        pages = sorted(data.get('query', {}).get('pages', {}).values(), key=lambda p: p.get('index', 99))
        page = next((p for p in pages if approved(p)), None)
    if not page: raise RuntimeError('No approved photo: ' + row['key'])
    info = page['imageinfo'][0]; meta = info['extmetadata']
    url = info.get('thumburl', info['url'])
    suffix = '.png' if urllib.parse.urlsplit(url).path.lower().endswith('.png') else '.jpg'
    filename = row['key'] + suffix
    data = fetch(url)
    if not (data.startswith(b'\xff\xd8') or data.startswith(b'\x89PNG')): raise RuntimeError('Not a supported photo: ' + row['key'])
    (ROOT / 'assets/photos' / filename).write_bytes(data)
    item = {'id': 'photo-' + row['key'], 'kind': 'image', 'answer': row['answer'], 'category': row['category'], 'src': './assets/photos/' + filename, 'builtin': True, 'modes': ['pieces'], 'source': info['descriptionurl'], 'title': page['title'], 'author': plain(meta.get('Artist', {}).get('value', '')), 'license': meta['LicenseShortName']['value'], 'licenseUrl': meta.get('LicenseUrl', {}).get('value', 'https://commons.wikimedia.org/wiki/Commons:Public_domain'), 'description': plain(meta.get('ImageDescription', {}).get('value', ''))[:700]}
    cache.write_text(json.dumps(item, ensure_ascii=False, indent=2), encoding='utf-8')
    return item

def icons():
    metadata = json.loads(fetch('https://raw.githubusercontent.com/hfg-gmuend/openmoji/17.0.0/data/openmoji.json'))
    lookup = {i['emoji'].replace('\ufe0f', ''): i for i in metadata}
    results = []
    for row in SOURCES['extraIcons']:
        source = lookup[row['emoji'].replace('\ufe0f', '')]
        filename = row['key'] + '.svg'
        url = 'https://raw.githubusercontent.com/hfg-gmuend/openmoji/17.0.0/color/svg/' + source['hexcode'] + '.svg'
        target = ROOT / 'assets/objects' / filename
        if not target.exists(): target.write_bytes(fetch(url))
        results.append({'id': 'image-' + row['key'], 'kind':'image', 'answer':row['answer'], 'category':row['category'], 'src':'./assets/objects/' + filename, 'builtin':True, 'modes':['overlap'], 'author':'OpenMoji — ' + source['openmoji_author'], 'license':'CC BY-SA 4.0', 'licenseUrl':'https://creativecommons.org/licenses/by-sa/4.0/', 'source':'https://openmoji.org/library/emoji-' + source['hexcode'] + '/'})
    (ROOT / 'js/extra-images.js').write_text('export const extraImages = ' + json.dumps(results,ensure_ascii=False,indent=2) + ';\n',encoding='utf-8')
    print('Imported icons:',len(results),flush=True)

if __name__ == '__main__':
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        jobs = {pool.submit(photo,row):row for row in SOURCES['photos']}
        done=[]; failed=[]
        for job in concurrent.futures.as_completed(jobs):
            row=jobs[job]
            try: done.append(job.result())
            except Exception as error: failed.append(row['key']); print('PHOTO ERROR',row['key'],str(error)[:180],flush=True)
            if (len(done)+len(failed))%10==0: print('Photos:',len(done),'failed:',len(failed),flush=True)
    done.sort(key=lambda p:next(i for i,r in enumerate(SOURCES['photos']) if p['id']=='photo-'+r['key']))
    (ROOT/'js/photo-catalog.js').write_text('export const photoItems = '+json.dumps(done,ensure_ascii=False,indent=2)+';\n',encoding='utf-8')
    icons()
    print('Finished. Photos:',len(done),'missing:',','.join(failed),flush=True)
