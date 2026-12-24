"""Measure existing quiz audio and flag semantic mismatches for review with CLAP.

This is a screening aid, not proof that a sound is perceptually correct.
It never generates audio or downloads any recordings.
"""
import os,json,subprocess,math,argparse
from pathlib import Path
import numpy as np
os.environ.setdefault('HF_HOME',str(Path.home()/'.local/share/recreation-games/model-cache'))
os.environ.setdefault('HF_HUB_DISABLE_PROGRESS_BARS','1')
import torch
from transformers import ClapModel,ClapProcessor
torch.set_num_threads(4)
ROOT=Path(__file__).resolve().parents[1]
WORK=Path.home()/'.local/share/recreation-games'
FFMPEG=Path.home()/'AppData/Local/Programs/Python/Python313/Lib/site-packages/imageio_ffmpeg/binaries/ffmpeg-win-x86_64-v9.0.2.exe'
parser=argparse.ArgumentParser();parser.add_argument('--only',default='');parser.add_argument('--report',default='sound-audit.json');args=parser.parse_args()
catalog=json.loads((WORK/'audit-catalog.json').read_text(encoding='utf-8'))
texts=[x['description'] for x in catalog]+['Electronic beeps and synthetic oscillator tones.','Broadband white noise and static hiss.','People speaking words.','Instrumental music playing a melody.','Almost silent audio.','A wind gust blowing directly into a microphone.']
print('Loading CLAP audio classification model',flush=True)
processor=ClapProcessor.from_pretrained('laion/clap-htsat-unfused')
model=ClapModel.from_pretrained('laion/clap-htsat-unfused',use_safetensors=True).eval()
def embedding(value):
 if isinstance(value,torch.Tensor):return value
 for field in ['pooler_output','text_embeds','audio_embeds']:
  if getattr(value,field,None)is not None:return getattr(value,field)
 raise TypeError('Unrecognized embedding output')
with torch.no_grad():
 text_features=embedding(model.get_text_features(**processor(text=texts,return_tensors='pt',padding=True)))
 text_features=torch.nn.functional.normalize(text_features,dim=-1)
results=[]
for index,row in enumerate(catalog):
 if args.only and row['key'] not in args.only.split(','):continue
 file=ROOT/'assets/audio'/f"{row['key']}.mp3"
 data=subprocess.run([str(FFMPEG),'-v','error','-i',str(file),'-f','f32le','-ar','48000','-ac','1','-'],capture_output=True,check=True).stdout
 samples=np.frombuffer(data,dtype='<f4').copy()
 # Measure the stereo export itself. FFmpeg's equal-power mono downmix can
 # exceed full scale even when both source channels have adequate headroom.
 stereo_data=subprocess.run([str(FFMPEG),'-v','error','-i',str(file),'-f','f32le','-ar','48000','-ac','2','-'],capture_output=True,check=True).stdout
 stereo=np.frombuffer(stereo_data,dtype='<f4');peak=float(np.max(np.abs(stereo)));rms=float(np.sqrt(np.mean(stereo*stereo)))
 with torch.no_grad():
  features=embedding(model.get_audio_features(**processor(audio=samples,sampling_rate=48000,return_tensors='pt')))
  scores=(torch.nn.functional.normalize(features,dim=-1)@text_features.T)[0].cpu().numpy()
 order=np.argsort(-scores);rank=int(np.where(order==index)[0][0])+1
 frames=stereo[:len(stereo)//4800*4800].reshape(-1,4800);frame_rms=np.sqrt(np.mean(frames*frames,axis=1))
 result={'key':row['key'],'answer':row['answer'],'seconds':len(stereo)/96000,'peak':peak,'rmsDb':20*math.log10(max(rms,1e-12)),'nearSilentFraction':float(np.mean(frame_rms<0.0001)),'clippedFraction':float(np.mean(np.abs(stereo)>=0.999)),'targetRank':rank,'targetSimilarity':float(scores[index]),'top':[(catalog[int(i)]['key'] if i<len(catalog) else texts[int(i)],round(float(scores[i]),4))for i in order[:5]],'needsReview':bool(rank>5 or scores[index]<0.15 or peak<0.01)}
 results.append(result);print(row['key'],'rank',rank,'similarity',round(float(scores[index]),3),'top',result['top'][0][0],flush=True)
 (WORK/args.report).write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding='utf-8')
print('Audited',len(results),'Review flags',sum(r['needsReview']for r in results),flush=True)
