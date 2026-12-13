"""Score and time a narrated tour. Run after rendering the numbered frames."""
import json
import os
import subprocess
import sys
import urllib.request
from pathlib import Path

import numpy as np
from scipy.io import wavfile
from scipy.signal import fftconvolve

BASE = Path(__file__).resolve().parent.parent
WORK = BASE / ".work"
WORK.mkdir(exist_ok=True)
# Starting frame and exclusive end of each spoken phrase.
SCRIPT = [
    (0, 82, "Welcome to Chymes at Gurney, in Kuala Lumpur."),
    (82, 206, "Just off the foyer, the kitchen wraps around to a private laundry yard."),
    (206, 362, "There's room for six at dinner, with the twin towers framed by the living room windows."),
    (362, 501, "The main bedroom follows the curve of the building, right into the en suite."),
    (501, 582, "Across the hall is a second bathroom."),
    (582, 698, "And the second bedroom looks out past the air conditioning ledge."),
    (698, 792, "Nine hundred and ninety-five square feet, from above.")
]
RATE = 24000

def speech(line, index):
    file = WORK / f'{index}.wav'
    if not file.exists():
        payload = dict(model="gpt-4o-mini-tts", voice="coral", input=line,
            instructions="You are narrating an architectural film. Speak in a warm, inviting, relaxed voice with a light Malaysian English accent. Pronounce Chymes like chimes.",
            response_format="wav")
        req = urllib.request.Request("https://api.openai.com/v1/audio/speech",
            json.dumps(payload).encode(), headers={"Content-Type":"application/json",
            "Authorization":"Bearer " + os.environ['OPENAI_API_KEY_ALL']})
        with urllib.request.urlopen(req, timeout=75) as response:
            file.write_bytes(response.read())
    return file

def run(*args):
    return subprocess.check_output(['ffmpeg','-v','error','-y',*args])

def narration():
    track = np.zeros(SCRIPT[-1][1] * 1000)
    captions = ['WEBVTT','']
    def timestamp(f):
        return f'00:00:{f/24:06.3f}'
    for i,(start,end,line) in enumerate(SCRIPT):
        source = speech(line, i)
        raw = np.frombuffer(run('-i',str(source),'-ar','24000','-ac','1','-f','f32le','-'),np.float32)
        active = np.flatnonzero(abs(raw) > 0.009)
        raw = raw[max(0,active[0]-1500):active[-1]+3000]
        speed = max(0.97, len(raw) / ((end-start-6)*1000))
        print(i, len(raw)/RATE, speed, flush=True)
        wavfile.write(WORK/'temp.wav',RATE,raw)
        clip = np.frombuffer(run('-i',str(WORK/'temp.wav'),'-af',f'atempo={speed},acompressor=threshold=0.12:ratio=3:attack=10:release=110','-f','f32le','-'),np.float32)
        offset = start*1000+3000
        n=min(len(clip),len(track)-offset)
        track[offset:offset+n] = clip[:n] * min(.102/np.std(clip), .8/np.max(abs(clip)))
        captions += [f'{timestamp(start)} --> {timestamp(end)}',line,'']
    (BASE/'public/tour.vtt').write_text('\n'.join(captions))
    return track

def music(samples):
    # Original electric piano pattern, slow stereo pad and short stereo room.
    bed = np.zeros((samples,2))
    rng = np.random.default_rng(19)
    for i, chord in enumerate([[38,50,57,61,64,66],[33,49,57,59,64,69],
                               [35,50,57,61,66,69],[30,49,57,61,64,68],
                               [31,50,55,59,62,69],[33,52,57,59,62,66],
                               [38,50,57,61,66,69]]):
        for j,n in enumerate(chord + [chord[4]+12,chord[3]+12,chord[2]+12]):
            at=int(RATE*(i*4.72 + [0,.03,.14,.38,.74,1.55,2.36,3.18,3.94][j]))
            t=np.arange(max(0,min(RATE*9,samples-at)))/RATE
            if not len(t): continue
            p=2*np.pi*t*440*2**((n-69)/12)
            tone=(np.sin(p+.4*np.exp(-3*t)*np.sin(2*p))+.19*np.sin(2.005*p))
            env=np.exp(-t*(.46 if j<5 else 1.25))*(1-np.exp(-t*(3 if j<4 else 46)))
            for side in [0,1]:
                bed[at:at+len(t),side]+=(tone*env+.38*np.sin(p*(.998+side*.004))*np.sin(np.pi*t/9)**2)*(.73 if j<6 else .44)*(1-.27*abs(side-j%2))
    for side in [0,1]:
        impulse=rng.normal(size=RATE*3)*np.exp(-np.arange(RATE*3)/RATE*2.1)
        bed[:,side]+=fftconvolve(bed[:,side],impulse)[:samples]*.008
    bed[-RATE*3:] *= np.linspace(1,0,RATE*3)[:,None]
    return bed*(.021/np.std(bed))

if __name__=='__main__':
    voice=narration()
    mix = voice[:,None]+music(len(voice))
    wavfile.write(WORK/'mix.wav',RATE,np.int16(np.clip(mix,-1,1)*32766))
    if 'mux' in sys.argv:
        run('-i',str(WORK/'silent.mp4'),'-i',str(WORK/'mix.wav'),'-c:v','copy','-c:a','aac','-b:a','128k','-ar','48000','-movflags','+faststart',str(BASE/'public/walkthrough.mp4'))
