# Fala completa com a voz da chegada do Doc (Chatterbox Multilingual, Resemble AI, licença MIT).
# Lê uma frase por linha de fala.txt e usa fontes/voz-chegada-ref.wav (4,9 s da chegada, voz criada pelo Gemini)
# como modelo de voz. Saída: fala-voz-chegada.wav (frases separadas por 0,35 s de silêncio).
#   python clonar.py            (rode dentro de tools/doc-lipsync, com o ambiente do Chatterbox ativo)
import time
import torch
import torchaudio as ta
from chatterbox.mtl_tts import ChatterboxMultilingualTTS

torch.manual_seed(7)
device = 'cuda' if torch.cuda.is_available() else 'cpu'
m = ChatterboxMultilingualTTS.from_pretrained(device=device)
pause = torch.zeros(1, int(m.sr * 0.35))
parts = []
for i, line in enumerate(l.strip() for l in open('fala.txt', encoding='utf-8') if l.strip()):
    t0 = time.time()
    w = m.generate(line, language_id='pt', audio_prompt_path='fontes/voz-chegada-ref.wav', exaggeration=0.6, cfg_weight=0.5, temperature=0.7)
    parts += [w.cpu(), pause]
    print(f'frase {i + 1}: {w.shape[-1] / m.sr:.1f}s em {time.time() - t0:.0f}s', flush=True)
ta.save('fala-voz-chegada.wav', torch.cat(parts, dim=-1), m.sr)
print('ok: fala-voz-chegada.wav')
