"""Level extra Sound effects (5 s WAV) to MP3 and append them to the sound catalog.

Source WAVs stay outside the repository in ~/.local/share/recreation-games/sound-expansion.
Usage: python scripts/add-audio.py [--only key,key]
"""
import argparse, json, re, subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WORK = Path.home() / '.local/share/recreation-games/sound-expansion'
FFMPEG = Path.home() / 'AppData/Local/Programs/Python/Python313/Lib/site-packages/imageio_ffmpeg/binaries/ffmpeg-win-x86_64-v9.0.2.exe'
TARGET = ROOT / 'assets/audio'
LOUDNORM = 'loudnorm=I=-20:TP=-2:LRA=11'
parser = argparse.ArgumentParser(); parser.add_argument('--only', default=''); args = parser.parse_args()
rows = json.loads((TARGET / 'extra-list.json').read_text(encoding='utf-8'))
only = set(filter(None, args.only.split(',')))

def measure(path):
    result = subprocess.run([str(FFMPEG), '-hide_banner', '-i', str(path), '-af', LOUDNORM + ':print_format=json', '-f', 'null', '-'], capture_output=True, text=True, check=True)
    return json.loads(re.search(r'\{\s*"input_i".*?\}', result.stderr, re.S).group())

def encode(source, target, audio_filter):
    subprocess.run([str(FFMPEG), '-v', 'error', '-y', '-i', str(source), '-t', '5', '-af', audio_filter, '-ar', '48000', '-codec:a', 'libmp3lame', '-q:a', '2', str(target)], check=True)

missing = []; levels = []
for row in rows:
    source = WORK / (row['key'] + '.wav'); target = TARGET / (row['key'] + '.mp3')
    if not source.exists(): missing.append(row['key']); continue
    if target.exists() and not (only and row['key'] in only): continue
    stats = measure(source)
    if stats['input_i'] == '-inf': print('SILENT', row['key']); missing.append(row['key']); continue
    encode(source, target, LOUDNORM + ':linear=true:measured_I={input_i}:measured_TP={input_tp}:measured_LRA={input_lra}:measured_thresh={input_thresh}:offset={target_offset}'.format(**stats))
    final = measure(target)
    # Short effects can confuse loudnorm's gate; fall back to a constant gain within peak headroom.
    if float(final['input_i']) < -24 and float(final['input_tp']) < -6:
        gain = min(-20 - float(stats['input_i']), -2 - float(stats['input_tp']))
        encode(source, target, f'volume={gain}dB'); final = measure(target)
    if float(final['input_tp']) > -0.5:
        encode(source, target, f"volume={-2 - float(stats['input_tp'])}dB"); final = measure(target)
    levels.append({'key': row['key'], 'beforeLUFS': float(stats['input_i']), 'afterLUFS': float(final['input_i']), 'truePeakDb': float(final['input_tp'])})
    print(row['key'], stats['input_i'], '->', final['input_i'], 'LUFS', flush=True)
catalog_path = ROOT / 'js/audio-catalog.js'
text = catalog_path.read_text(encoding='utf-8')
start = text.index('export const audioItems = ') + len('export const audioItems = ')
items = json.loads(text[start:text.rindex(']') + 1])
known = {item['id'] for item in items}
for row in rows:
    if (TARGET / (row['key'] + '.mp3')).exists() and 'audio-' + row['key'] not in known:
        items.append({'id': 'audio-' + row['key'], 'kind': 'audio', 'answer': row['answer'], 'category': row['category'],
                      'src': f"./assets/audio/{row['key']}.mp3", 'builtin': True, 'modes': ['sound']})
catalog_path.write_text(text[:start] + json.dumps(items, ensure_ascii=False, indent=2) + ';\n', encoding='utf-8')
if levels: (WORK / 'extra-audio-levels.json').write_text(json.dumps(levels, indent=2), encoding='utf-8')
print('sounds:', len(items), 'missing:', ','.join(missing) or 'none')
