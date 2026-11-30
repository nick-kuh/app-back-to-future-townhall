# Monta a sequência de trechos-base do Doc para a fala (sem repetir o mesmo trecho em seguida) e, depois da boca
# refeita, aplica um enquadramento por trecho (perto/médio/aberto, espelhado ou não), como cortes de câmera.
import sys, json, subprocess, random
import numpy as np
S = sys.argv[2]
boxes = np.load(f'{S}/boxes.npy'); N = len(boxes); FPS = 24
h = N // 2; q1, q2 = h // 2, h + (N - h) // 2
SEG = [(0, q1), (q1, h), (h, q2), (q2, N)]                     # 4 trechos de ~3,4 s
def plan(nframes, seed=7):
    rnd, order, last = random.Random(seed), [], -1
    while sum(SEG[i][1] - SEG[i][0] for i in order) < nframes:
        i = rnd.choice([k for k in range(4) if k != last]); order.append(i); last = i
    return order
if sys.argv[1] == 'seq':                                        # seq <segundos da fala>
    nf = int(float(sys.argv[3]) * FPS) + 2
    order = plan(nf); mp = [f for i in order for f in range(*SEG[i])]
    json.dump(mp, open(f'{S}/mapa.json', 'w')); json.dump(order, open(f'{S}/ordem.json', 'w'))
    parts = ''.join(f"[0:v]trim=start_frame={SEG[i][0]}:end_frame={SEG[i][1]},setpts=PTS-STARTPTS[s{k}];" for k, i in enumerate(order))
    cat = ''.join(f'[s{k}]' for k in range(len(order))) + f'concat=n={len(order)}:v=1[v]'
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', f'{S}/face.mp4', '-filter_complex', parts + cat, '-map', '[v]', '-r', str(FPS),
                    '-c:v', 'libx264', '-crf', '16', '-pix_fmt', 'yuv420p', f'{S}/seq.mp4'], check=True)
    print('trechos:', order, 'quadros:', len(mp))
else:                                                           # cortes <entrada boca refeita> <saída>
    order = json.load(open(f'{S}/ordem.json')); src, out = sys.argv[3], sys.argv[4]
    W, H = 1280, 720; looks = [(1.0, 0), (1.18, 1), (1.32, 0), (1.0, 1), (1.18, 0), (1.32, 1)]
    filt, t = '', 0
    for k, i in enumerate(order):
        n = SEG[i][1] - SEG[i][0]; z, flip = looks[k % len(looks)]
        b = boxes[SEG[i][0]:SEG[i][1]].mean(axis=0)            # y1, y2, x1, x2 médios do rosto no trecho
        cw, ch = int(W / z) // 2 * 2, int(H / z) // 2 * 2
        cx = int(min(max((b[2] + b[3]) / 2 - cw / 2, 0), W - cw)); cy = int(min(max((b[0] + b[1]) / 2 - ch * 0.42, 0), H - ch))
        filt += f"[0:v]trim=start_frame={t}:end_frame={t + n},setpts=PTS-STARTPTS,crop={cw}:{ch}:{cx}:{cy},scale={W}:{H}:flags=lanczos{',hflip' if flip else ''},setsar=1[c{k}];"
        t += n
    filt += ''.join(f'[c{k}]' for k in range(len(order))) + f'concat=n={len(order)}:v=1[v]'
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', src, '-filter_complex', filt, '-map', '[v]', '-map', '0:a', '-shortest',
                    '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', out], check=True)
    print('ok', out)
