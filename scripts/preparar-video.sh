#!/usr/bin/env bash
# Prepara um vídeo para o telão: H.264 + AAC em .mp4, no máximo 1080p e 30 qps, com o índice no começo do arquivo
# (+faststart, para começar a tocar antes de baixar tudo). A qualidade visual fica praticamente igual (CRF 22);
# o tamanho costuma cair bastante em vídeos exportados com bitrate alto.
#
#   scripts/preparar-video.sh entrada.mov [saida.mp4]
#
# Precisa do ffmpeg instalado (macOS: brew install ffmpeg · Windows: winget install ffmpeg).
set -euo pipefail
in="${1:?uso: scripts/preparar-video.sh entrada [saida.mp4]}"
out="${2:-${in%.*}-telao.mp4}"
[ "$in" = "$out" ] && { echo "A saída precisa ser outro arquivo."; exit 1; }
ffmpeg -hide_banner -loglevel error -stats -y -i "$in" \
  -map 0:v:0 -map '0:a:0?' \
  -vf "scale='min(1920,iw)':'min(1080,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2,fps='min(30,source_fps)'" \
  -c:v libx264 -preset slow -crf 22 -profile:v high -pix_fmt yuv420p -maxrate 6M -bufsize 12M \
  -c:a aac -b:a 160k -ac 2 \
  -movflags +faststart "$out"
mb() { echo "$(( $(wc -c < "$1") / 1048576 )) MB"; }
echo "pronto: $out ($(mb "$in") → $(mb "$out"))"
