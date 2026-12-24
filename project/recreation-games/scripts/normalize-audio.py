"""Level existing quiz effects; preserve source files outside the repository."""
import argparse, json, os, re, shutil, subprocess
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
WORK=Path.home()/'.local/share/recreation-games'
FFMPEG=Path.home()/'AppData/Local/Programs/Python/Python313/Lib/site-packages/imageio_ffmpeg/binaries/ffmpeg-win-x86_64-v9.0.2.exe'
BACKUP=WORK/'audio-before-leveling'
BACKUP.mkdir(exist_ok=True)
parser=argparse.ArgumentParser();parser.add_argument('--only');args=parser.parse_args()
report=WORK/'audio-levels.json'
results=json.loads(report.read_text()) if args.only and report.exists() else []
for original in sorted((ROOT/'assets/audio').glob('*.mp3')):
 key=original.stem
 if args.only and key not in args.only.split(','):continue
 backup=BACKUP/original.name
 if not backup.exists():shutil.copy2(original,backup)
 source=WORK/'sound-expansion/cicada-refined.wav' if key=='cicada' else backup
 measure=subprocess.run([str(FFMPEG),'-hide_banner','-i',str(source),'-af','loudnorm=I=-20:TP=-2:LRA=11:print_format=json','-f','null','-'],capture_output=True,text=True,check=True)
 stats=json.loads(re.search(r'\{\s*"input_i".*?\}',measure.stderr,re.S).group())
 if stats['input_i']=='-inf':raise ValueError(f'{key}: silent source')
 filt='loudnorm=I=-20:TP=-2:LRA=11:linear=true:measured_I={input_i}:measured_TP={input_tp}:measured_LRA={input_lra}:measured_thresh={input_thresh}:offset={target_offset}'.format(**stats)
 temporary=WORK/f'{key}-leveled.mp3'
 subprocess.run([str(FFMPEG),'-v','error','-y','-i',str(source),'-af',filt,'-ar','48000','-codec:a','libmp3lame','-q:a','2',str(temporary)],check=True)
 verify=subprocess.run([str(FFMPEG),'-hide_banner','-i',str(temporary),'-af','loudnorm=I=-20:TP=-2:LRA=11:print_format=json','-f','null','-'],capture_output=True,text=True,check=True)
 final=json.loads(re.search(r'\{\s*"input_i".*?\}',verify.stderr,re.S).group())
 # Short effects can confuse loudnorm's dynamic gate; use measured constant gain
 # when the output became quiet despite ample peak headroom.
 if float(final['input_i']) < -24 and float(final['input_tp']) < -6:
  gain=min(-20-float(stats['input_i']),-2-float(stats['input_tp']))
  subprocess.run([str(FFMPEG),'-v','error','-y','-i',str(source),'-af',f'volume={gain}dB','-ar','48000','-codec:a','libmp3lame','-q:a','2',str(temporary)],check=True)
  verify=subprocess.run([str(FFMPEG),'-hide_banner','-i',str(temporary),'-af','loudnorm=I=-20:TP=-2:LRA=11:print_format=json','-f','null','-'],capture_output=True,text=True,check=True)
  final=json.loads(re.search(r'\{\s*"input_i".*?\}',verify.stderr,re.S).group())
 if float(final['input_tp'])>-.5:raise ValueError(f'{key}: insufficient peak headroom')
 os.replace(temporary,original)
 results=[r for r in results if r['key']!=key]
 results.append({'key':key,'beforeLUFS':float(stats['input_i']),'afterLUFS':float(final['input_i']),'truePeakDb':float(final['input_tp'])})
 print(key,stats['input_i'],'->',final['input_i'],'LUFS',flush=True)
(WORK/'audio-levels.json').write_text(json.dumps(results,indent=2),encoding='utf-8')
print('Leveled',len(results),'existing effects; original backups retained',flush=True)
