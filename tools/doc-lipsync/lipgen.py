# Wav2Lip com a posição do rosto guardada: "cache" detecta o rosto uma vez nos vídeos-base do Doc;
# "gen" refaz a boca numa sequência montada desses vídeos (mapa: quadro da sequência -> quadro-base), sem detectar de novo.
import sys, os, json
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
W = os.path.join(HERE, 'Wav2Lip')
mode, face, audio, out = sys.argv[1:5]
mapfile = sys.argv[5] if len(sys.argv) > 5 else None
cache = os.path.join(HERE, 'boxes.npy')
sys.argv = ['inference.py', '--checkpoint_path', os.path.join(HERE, 'models/wav2lip_gan.pth'), '--face', os.path.abspath(face),
            '--audio', os.path.abspath(audio), '--outfile', os.path.abspath(out), '--pads', '0', '15', '0', '0', '--nosmooth']
os.chdir(W); sys.path.insert(0, W)
import inference as I
orig = I.face_detect
if mode == 'cache':
    def fd(images):
        r = orig(images)
        np.save(cache, np.array([c for _, c in r]))
        print('rostos guardados:', len(r))
        return r
else:
    boxes = np.load(cache); mp = json.load(open(os.path.abspath(os.path.join(HERE, mapfile))))
    def fd(images):
        res = []
        for k, img in enumerate(images):
            y1, y2, x1, x2 = map(int, boxes[mp[k]])
            res.append([img[y1:y2, x1:x2], (y1, y2, x1, x2)])
        return res
I.face_detect = fd
I.main()
