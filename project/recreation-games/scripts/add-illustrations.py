"""Convert extra imagegen PNG cutouts to WebP and append them to the overlap catalog.

Source PNGs stay outside the repository in ~/.local/share/recreation-games/illustration-expansion.
Usage: python scripts/add-illustrations.py [--only key,key]
"""
import argparse, json, subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WORK = Path.home() / '.local/share/recreation-games/illustration-expansion'
TARGET = ROOT / 'assets/illustrations'
TEMPLATE = ("Premium 3D product illustration for a children's object-identification game. One subject only: {subject}. "
            "Instantly recognizable, accurate defining features, friendly softly rounded forms with believable materials, crisp silhouette, "
            "subtle tactile detail, beautiful soft studio highlights and controlled natural shading. Tasteful warm color accents, match a polished "
            "editorial 3D cutout collection. Full subject completely inside a square canvas with generous 10 percent transparent padding on all sides, "
            "centered, three-quarter view unless front view is clearer. Genuinely transparent alpha background, no floor or external shadow, no scenery, "
            "no people, no face added to objects, no words, no readable branding, no label, no border, no watermark, no other object. This cutout will "
            "overlap other cutouts in a quiz; preserve clear silhouette and transparent surrounding pixels. High resolution.")
parser = argparse.ArgumentParser(); parser.add_argument('--only', default=''); args = parser.parse_args()
rows = json.loads((TARGET / 'extra-list.json').read_text(encoding='utf-8'))
only = set(filter(None, args.only.split(',')))
missing = []
for row in rows:
    source = WORK / (row['key'] + '.png'); target = TARGET / (row['key'] + '.webp')
    if not source.exists(): missing.append(row['key']); continue
    if target.exists() and not (only and row['key'] in only): continue
    alpha = subprocess.run(['magick', str(source), '-format', '%[channels] %[fx:mean.a]', 'info:'], capture_output=True, text=True, check=True).stdout
    if 'a' not in alpha.split()[0] or float(alpha.split()[-1]) > 0.97:
        print('NO TRANSPARENCY', row['key'], alpha.strip()); missing.append(row['key']); continue
    # Trim the transparent margin, then centre the subject at 80% of a 1254px square like the first collection.
    # Faint stray pixels would inflate a plain trim, so take the bounding box of clearly visible pixels.
    box = subprocess.run(['magick', str(source), '-alpha', 'extract', '-threshold', '8%', '-format', '%@', 'info:'], capture_output=True, text=True, check=True).stdout.strip()
    subprocess.run(['magick', str(source), '-crop', box, '+repage', '-resize', '1004x1004', '-background', 'none', '-gravity', 'center',
                    '-extent', '1254x1254', '-quality', '88', '-define', 'webp:alpha-quality=100', str(target)], check=True)
catalog_path = ROOT / 'js/illustrations.js'
text = catalog_path.read_text(encoding='utf-8')
items = json.loads(text[text.index('['):text.rindex(']') + 1])
prompts = json.loads((TARGET / 'prompts.json').read_text(encoding='utf-8'))
known = {item['id'] for item in items}; prompted = {image['key'] for image in prompts['images']}
for row in rows:
    if not (TARGET / (row['key'] + '.webp')).exists(): continue
    if 'image-' + row['key'] not in known:
        items.append({'id': 'image-' + row['key'], 'answer': row['answer'], 'category': row['category'], 'kind': 'image', 'builtin': True,
                      'modes': ['overlap'], 'src': f"./assets/illustrations/{row['key']}.webp", 'author': 'imagegen으로 제작', 'source': './assets/illustrations/prompts.json'})
    if row['key'] not in prompted:
        prompts['images'].append({'key': row['key'], 'prompt': TEMPLATE.format(subject=row['subject']), 'file': row['key'] + '.webp'})
catalog_path.write_text('export const illustrationItems = ' + json.dumps(items, ensure_ascii=False, indent=2) + ';\n', encoding='utf-8')
(TARGET / 'prompts.json').write_text(json.dumps(prompts, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print('illustrations:', len(items), 'missing:', ','.join(missing) or 'none')
