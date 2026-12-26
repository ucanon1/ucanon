"""Find, review and save extra Wikimedia Commons photos for the piece game.

  python scripts/add-photos.py search <key> "<commons search words | cat:Commons category>" [--work DIR] [--limit 8]
      Downloads approved candidates to DIR/<key>/ and builds DIR/<key>/sheet.jpg (numbered contact sheet).
  python scripts/add-photos.py save <key> <number> <answer> <category> [--work DIR]
      Copies the chosen candidate to assets/photos/<key>.<ext> and writes <key>.source.json.
  python scripts/add-photos.py build
      Appends saved extra photos (assets/photos/extra-list.json order) to picture-sources.json and photo-catalog.js.
"""
import argparse, html, json, os, re, shutil, subprocess, sys, tempfile, time
import urllib.error, urllib.parse, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PHOTOS = ROOT / 'assets/photos'
HEADERS = {'User-Agent': 'ClassroomQuizPhotoImporter/1.0 (attribution retained)'}
THROTTLE = Path(tempfile.gettempdir()) / 'commons-throttle'
GAP = 0.5


def wait_turn():
    """Space requests from all concurrent importer processes."""
    lock = THROTTLE.with_suffix('.lock')
    while True:
        try:
            os.mkdir(lock)
            break
        except FileExistsError:
            try:
                if time.time() - lock.stat().st_mtime > 30: os.rmdir(lock)
            except OSError: pass
            time.sleep(0.05)
    try:
        last = float(THROTTLE.read_text()) if THROTTLE.exists() else 0
        delay = last + GAP - time.time()
        if delay > 0: time.sleep(delay)
        THROTTLE.write_text(str(time.time()))
    except (OSError, ValueError):
        time.sleep(GAP)
    finally:
        try: os.rmdir(lock)
        except OSError: pass


def fetch(url):
    for attempt in range(4):
        wait_turn()
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=HEADERS), timeout=45) as r:
                return r.read()
        except urllib.error.HTTPError as error:
            if attempt == 3 or error.code not in (429, 500, 502, 503): raise
            pause = min(90, int(error.headers.get('Retry-After') or 20)) if error.code == 429 else 5
            time.sleep(pause)
        except (urllib.error.URLError, TimeoutError):
            if attempt == 3: raise
            time.sleep(4)


def plain(value):
    return re.sub(r'\s+', ' ', html.unescape(re.sub('<[^>]+>', '', value or ''))).strip()


def approved(page):
    if not page.get('imageinfo'): return False
    info = page['imageinfo'][0]; meta = info.get('extmetadata', {})
    license = meta.get('LicenseShortName', {}).get('value', '')
    if not re.search(r'\.(jpe?g|png)$', page['title'], re.I): return False
    if not re.search(r'CC BY|CC0|Public domain|^PD', license, re.I): return False
    if re.search(r'NC|ND', license): return False
    if re.search(r'diagram|engraving|illustration|drawing|painting|collage|montage|mosaic|logo|icon|map\b', page['title'], re.I): return False
    if min(info.get('width', 0), info.get('height', 0)) < 500: return False
    return True


def search(args):
    work = Path(args.work) / args.key
    if work.exists(): shutil.rmtree(work)
    work.mkdir(parents=True)
    if args.query.lower().startswith('cat:'):
        params = dict(generator='categorymembers', gcmtitle='Category:' + args.query[4:].strip(), gcmtype='file', gcmlimit=60)
    else:
        params = dict(generator='search', gsrsearch=args.query + ' filetype:bitmap -drawing -painting -diagram -collage -montage', gsrnamespace=6, gsrlimit=30)
    url = 'https://commons.wikimedia.org/w/api.php?' + urllib.parse.urlencode(dict(
        action='query', format='json', prop='imageinfo', iiprop='url|size|extmetadata', iiurlwidth=500, **params))
    for attempt in range(8):
        data = json.loads(fetch(url))
        if 'error' not in data: break
        if attempt == 7: sys.exit('Commons API error: ' + data['error'].get('code', ''))
        time.sleep(4)
    pages = sorted(data.get('query', {}).get('pages', {}).values(), key=lambda p: (p.get('index', 99), p['title']))
    kept = []
    for page in pages:
        if len(kept) >= args.limit: break
        if not approved(page): continue
        info = page['imageinfo'][0]
        try: data = fetch(info.get('thumburl') or info['url'])
        except Exception as error:
            print('skip', page['title'].encode('ascii', 'replace').decode(), str(error)[:60]); continue
        suffix = '.jpg' if data.startswith(b'\xff\xd8') else '.png' if data.startswith(b'\x89PNG') else None
        if not suffix: continue
        number = len(kept) + 1
        (work / f'{number}{suffix}').write_bytes(data)
        meta = info['extmetadata']
        kept.append({'number': number, 'file': f'{number}{suffix}', 'title': page['title'], 'source': info['descriptionurl'],
                     'author': plain(meta.get('Artist', {}).get('value', '')), 'license': meta['LicenseShortName']['value'],
                     'licenseUrl': meta.get('LicenseUrl', {}).get('value', 'https://commons.wikimedia.org/wiki/Commons:Public_domain'),
                     'description': plain(meta.get('ImageDescription', {}).get('value', ''))[:700]})
    (work / 'candidates.json').write_text(json.dumps(kept, ensure_ascii=False, indent=2), encoding='utf-8')
    if kept:
        command = ['magick', 'montage']
        for item in kept: command += ['-label', str(item['number']), str(work / item['file'])]
        command += ['-tile', '4x', '-geometry', '380x300+6+6', '-pointsize', '28', '-background', 'white', '-quality', '80', str(work / 'sheet.jpg')]
        subprocess.run(command, check=True)
    for item in kept:
        print(item['number'], '|', item['license'], '|', item['title'].encode('ascii', 'replace').decode())
    print('sheet:', work / 'sheet.jpg' if kept else 'NO CANDIDATES')


def save(args):
    work = Path(args.work) / args.key
    item = next(i for i in json.loads((work / 'candidates.json').read_text(encoding='utf-8')) if i['number'] == args.number)
    url = 'https://commons.wikimedia.org/w/api.php?' + urllib.parse.urlencode(dict(
        action='query', format='json', prop='imageinfo', iiprop='url', iiurlwidth=960, titles=item['title']))
    info = next(iter(json.loads(fetch(url))['query']['pages'].values()))['imageinfo'][0]
    data = fetch(info.get('thumburl') or info['url'])
    suffix = '.jpg' if data[:2] == bytes([255, 216]) else '.png' if data[1:4] == bytes([80, 78, 71]) else None
    if not suffix: sys.exit('unsupported image format')
    for old in PHOTOS.glob(args.key + '.*'):
        if old.suffix in ('.jpg', '.png'): old.unlink()
    filename = args.key + suffix
    (PHOTOS / filename).write_bytes(data)
    record = {'id': 'photo-' + args.key, 'kind': 'image', 'answer': args.answer, 'category': args.category,
              'src': './assets/photos/' + filename, 'builtin': True, 'modes': ['pieces'], 'source': item['source'],
              'title': item['title'], 'author': item['author'], 'license': item['license'],
              'licenseUrl': item['licenseUrl'], 'description': item['description']}
    (PHOTOS / (args.key + '.source.json')).write_text(json.dumps(record, ensure_ascii=False, indent=2), encoding='utf-8')
    print('saved', filename)


def build(_):
    sources = json.loads((ROOT / 'assets/picture-sources.json').read_text(encoding='utf-8'))
    extra = json.loads((PHOTOS / 'extra-list.json').read_text(encoding='utf-8'))
    known = {row['key'] for row in sources['photos']}
    for row in extra:
        if row['key'] not in known and (PHOTOS / (row['key'] + '.source.json')).exists():
            sources['photos'].append({'key': row['key'], 'answer': row['answer'], 'article': row.get('article', row['key']), 'category': row['category']})
    items = [json.loads((PHOTOS / (row['key'] + '.source.json')).read_text(encoding='utf-8')) for row in sources['photos'] if (PHOTOS / (row['key'] + '.source.json')).exists()]
    (ROOT / 'assets/picture-sources.json').write_text(json.dumps(sources, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    (ROOT / 'js/photo-catalog.js').write_text('export const photoItems = ' + json.dumps(items, ensure_ascii=False, indent=2) + ';\n', encoding='utf-8')
    print('photos:', len(items))


parser = argparse.ArgumentParser()
commands = parser.add_subparsers(dest='command', required=True)
p = commands.add_parser('search'); p.add_argument('key'); p.add_argument('query'); p.add_argument('--work', default=str(Path(tempfile.gettempdir()) / 'photo-candidates')); p.add_argument('--limit', type=int, default=8); p.set_defaults(run=search)
p = commands.add_parser('save'); p.add_argument('key'); p.add_argument('number', type=int); p.add_argument('answer'); p.add_argument('category'); p.add_argument('--work', default=str(Path(tempfile.gettempdir()) / 'photo-candidates')); p.set_defaults(run=save)
p = commands.add_parser('build'); p.set_defaults(run=build)
args = parser.parse_args(); args.run(args)
