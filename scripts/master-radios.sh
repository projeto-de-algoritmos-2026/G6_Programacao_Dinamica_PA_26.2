#!/usr/bin/env bash
# Masteriza arquivos locais (.mp3/.wav/.ogg/.flac) em client/public/audio/radio_*.mp3
# com estética de rádio analógico PS1/VHS (loop de 20s, 22050Hz mono).
#
# Uso:
#   1. Crie uma pasta local (ex: raw_radios/) com seus arquivos nomeados como:
#      radio_sayonara.mp3, radio_world_on_fire.mp3, radio_shattered_dream.mp3, etc.
#   2. Execute: bash scripts/master-radios.sh raw_radios
set -euo pipefail

SRC_DIR="${1:-raw_radios}"
DST_DIR="client/public/audio"

if [ ! -d "$SRC_DIR" ]; then
  echo "Pasta '$SRC_DIR' não encontrada. Crie-a e coloque os arquivos radio_*.mp3 (ou .wav/.ogg/.flac) dentro."
  exit 1
fi

shopt -s nullglob
COUNT=0
for f in "$SRC_DIR"/radio_*.*; do
  base="$(basename "${f%.*}")"
  out="$DST_DIR/${base}.mp3"
  echo "Masterizando $f -> $out"
  ffmpeg -y -v error -i "$f" \
    -filter_complex "[0:a]aresample=44100,atrim=0:21.6,asetpts=PTS-STARTPTS,asplit=2[tail_src][head_src];[tail_src]atrim=start=1.6,asetpts=PTS-STARTPTS[tail];[head_src]atrim=duration=1.6,asetpts=PTS-STARTPTS[head];[tail][head]acrossfade=d=1.6:c1=tri:c2=tri,highpass=f=240,lowpass=f=4800,vibrato=f=5:d=0.15,aecho=0.8:0.65:80|160:0.2|0.1,atrim=duration=20,asetpts=PTS-STARTPTS[radio];anoisesrc=color=pink:amplitude=0.0008:duration=20,highpass=f=3000[noise];[radio][noise]amix=inputs=2:duration=first:weights='1 0.1',loudnorm=I=-16:TP=-1.5,atrim=duration=20[out]" \
    -map '[out]' -ar 22050 -ac 1 -b:a 112k \
    "$out"
  COUNT=$((COUNT + 1))
done

echo "Concluído! $COUNT faixa(s) masterizada(s) em $DST_DIR."
