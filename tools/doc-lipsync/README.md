# Doc com a boca acompanhando a fala (grátis, no computador)

Gera o vídeo do Doc falando um texto qualquer, com a boca no tempo da voz, **sem gerar vídeo novo em IA**.
O Wav2Lip refaz só a boca em cima dos trechos falando que já temos (feitos no Gemini). Cada trecho ganha um
enquadramento diferente (perto/médio/aberto, espelhado ou não), como cortes de câmera, para não parecer repetição.

Resultado aprovado do texto: `public/videos/doc-completo-v1.mp4` (chegada + fala com voz Piper).
Pedido em aberto: **a fala inteira com a mesma voz da chegada** → `clonar.py` (Chatterbox) e depois os passos 4 a 6.

## Arquivos

| Arquivo | O que é |
| --- | --- |
| `fala.txt` | as 7 frases aprovadas (uma por linha; números por extenso para pronunciar certo) |
| `fontes/gemini-falando-1.mp4`, `-2.mp4` | os 2 vídeos originais do Doc falando (Gemini, 10 s cada) |
| `fontes/voz-chegada-ref.wav` | 4,9 s da voz da chegada ("Pelo grande raio, acabei de voltar de 2027"), modelo de voz |
| `fontes/teste-magi2-higgsfield.mp4` | teste do Higgsfield MAGI-2 (boca sincronizada nativa, pago em créditos) |
| `boxes.npy` | posição do rosto em cada um dos 328 quadros de `face.mp4` (pads 0 15 0 0, sem suavizar) |
| `lipgen.py` | Wav2Lip com o rosto guardado: `cache` detecta uma vez; `gen` refaz a boca sem detectar de novo |
| `montar.py` | `seq` monta a sequência de trechos; `cortes` aplica os enquadramentos depois da boca refeita |
| `clonar.py` | fala completa com a voz da chegada (Chatterbox Multilingual, licença MIT) |
| `wav2lip.patch` | ajustes no Wav2Lip para librosa/numpy novos e CPU |

## Passo a passo (rode dentro de `tools/doc-lipsync`; precisa de ffmpeg e Python 3.11+)

1. **Wav2Lip e modelos** (os pesos carregam como dados, `torch.load` com `weights_only=True`, sem desligar proteção):
   ```bash
   git clone --depth 1 https://github.com/Rudrabha/Wav2Lip.git && (cd Wav2Lip && git apply ../wav2lip.patch)
   mkdir -p models
   curl -L -o models/wav2lip_gan.pth https://huggingface.co/camenduru/Wav2Lip/resolve/main/checkpoints/wav2lip_gan.pth
   curl -L -o Wav2Lip/face_detection/detection/sfd/s3fd.pth https://www.adrianbulat.com/downloads/python-fan/s3fd-619a316812.pth
   python -m venv venv-lip && . venv-lip/bin/activate      # Windows: venv-lip\Scripts\activate
   pip install torch --index-url https://download.pytorch.org/whl/cpu   # com placa NVIDIA, use o índice CUDA
   pip install opencv-python-headless librosa numpy scipy tqdm piper-tts
   ```
2. **Vídeo-base do rosto** (tem que ser exatamente assim para bater com `boxes.npy`):
   ```bash
   ffmpeg -i fontes/gemini-falando-1.mp4 -i fontes/gemini-falando-2.mp4 -filter_complex "[0:v]trim=0:6.8,setpts=PTS-STARTPTS[a];[1:v]trim=0:6.8,setpts=PTS-STARTPTS[b];[a][b]concat=n=2:v=1[v]" -map "[v]" -an -c:v libx264 -crf 18 -pix_fmt yuv420p face.mp4
   ```
   Se trocar os vídeos-base, detecte o rosto de novo (uma vez, ~10 min na CPU): `python lipgen.py cache face.mp4 <áudio com 14 s ou mais> teste.mp4`.
3. **Voz** — escolha uma:
   - **Voz da chegada (pedido atual):** em outro ambiente, `pip install chatterbox-tts` e `python clonar.py` → `fala-voz-chegada.wav`.
   - **Piper (o que foi usado na v1):**
     ```bash
     curl -L -o models/pt_BR-faber-medium.onnx https://huggingface.co/rhasspy/piper-voices/resolve/main/pt/pt_BR/faber/medium/pt_BR-faber-medium.onnx
     curl -L -o models/pt_BR-faber-medium.onnx.json https://huggingface.co/rhasspy/piper-voices/resolve/main/pt/pt_BR/faber/medium/pt_BR-faber-medium.onnx.json
     python -m piper -m models/pt_BR-faber-medium.onnx -f fala.wav --sentence-silence 0.35 -- "$(tr '\n' ' ' < fala.txt)"
     ```
4. **Sequência de trechos:** `python montar.py seq . <duração da fala em segundos>` → `seq.mp4`, `mapa.json`, `ordem.json`.
5. **Boca refeita** (~1 min na CPU para 40 s de fala): `python lipgen.py gen seq.mp4 fala-voz-chegada.wav boca.mp4 mapa.json`
   e depois os enquadramentos: `python montar.py cortes . boca.mp4 fala-completa.mp4`.
6. **Juntar com a chegada** (sem atrasar o áudio, senão a boca desalinha):
   ```bash
   ffmpeg -i ../../public/videos/doc-chegada.mp4 -i fala-completa.mp4 -filter_complex "[0:v]scale=1280:720,fps=24,setsar=1,format=yuv420p[v0];[1:v]scale=1280:720,fps=24,setsar=1,format=yuv420p[v1];[0:a]aresample=44100,aformat=channel_layouts=stereo[a0];[1:a]aresample=44100,aformat=channel_layouts=stereo[a1];[v0][a0][v1][a1]concat=n=2:v=1:a=1[v][a]" -map "[v]" -map "[a]" -c:v libx264 -preset slow -crf 20 -c:a aac -b:a 160k -movflags +faststart ../../public/videos/doc-completo.mp4
   ```
7. **No app:** Painel do Doc → Mais opções → "Vídeo do Doc" = `/videos/doc-completo.mp4` e marque
   "O vídeo já traz a fala completa do Doc". O telão toca o vídeo, depois o jornal de 2027 (manchetes do dia) e o "2027".
