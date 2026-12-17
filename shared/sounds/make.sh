#!/bin/sh
# Rebuilds the sounds in this folder from the original recordings (see CREDITS.md for where to get them). Needs ffmpeg.
#   sh shared/sounds/make.sh <unzipped footsteps folder> <WWS_Escalator.ogg>
# Only needed to change them: the results are kept here.
set -e
src=$1; out=$(dirname "$0")
ff() { ffmpeg -nostdin -v error -y "$@"; }

# a small hard room, as noise that dies away in about half a second
ff -f lavfi -i "aevalsrc='(random(0)*2-1)*exp(-t*11)':s=44100:d=0.6" -af "highpass=f=250,lowpass=f=4200" "$out/room.wav"

# step <name> <from> <target mean dB> <extra filters> [room]: every sample, loud for running (r) and soft for walking (w)
step() {
  i=0
  for f in $2; do
    mean=$(ffmpeg -nostdin -hide_banner -i "$f" -af volumedetect -f null - 2>&1 | sed -n 's/.*mean_volume: \([-0-9.]*\) dB/\1/p')
    wobble=$(( (i * 7) % 5 - 2 ))                     # no two steps quite as loud as each other
    for kind in r w; do
      soft=0; tone=anull
      [ $kind = w ] && { soft=6; tone="lowpass=f=3800"; }
      gain=$(echo "$3 - ($mean) - $soft + $wobble * 0.6" | bc -l)
      if [ "$5" = room ]; then
        ff -i "$f" -i "$out/room.wav" -filter_complex "[0]$4,$tone,volume=${gain}dB,apad=pad_dur=0.5,asplit[a][b];[b][1]afir=irnorm=2,volume=-7dB[c];[a][c]amix=inputs=2:normalize=0:duration=first" -ac 1 -ar 22050 -c:a libvorbis -q:a 3 "$out/step/$1$i$kind.ogg"
      else
        ff -i "$f" -af "$4,$tone,volume=${gain}dB" -ac 1 -ar 22050 -c:a libvorbis -q:a 3 "$out/step/$1$i$kind.ogg"
      fi
    done
    i=$((i + 1)); [ $i = 8 ] && break
  done
  echo "$1: $i"
}
step concrete "$src/boots/*.ogg"  -27 "lowpass=f=7000"
step tile     "$src/boots/*.ogg"  -27 "anull" room
step metal    "$src/metal/*.ogg"  -30 "lowpass=f=6000"
step wood     "$src/wood/*.ogg"   -27 "anull"
step grass    "$src/grass/*.ogg"  -30 "anull"
step gravel   "$src/gravel/*.ogg" -29 "anull"
# one shoe in eight squeaks on the station floor
ff -i "$src/tile/3.ogg" -i "$out/room.wav" -filter_complex "[0]volume=-12dB,apad=pad_dur=0.5,asplit[a][b];[b][1]afir=irnorm=2,volume=-7dB[c];[a][c]amix=inputs=2:normalize=0:duration=first" -ac 1 -ar 22050 -c:a libvorbis -q:a 3 "$out/step/tile7r.ogg"

# twelve steady seconds of escalator, with the last two faded into the first two so it loops
ff -ss 19 -t 12 -i "$2" -filter_complex "pan=mono|c0=.5*c0+.5*c1,highpass=f=55,asplit[a][b];[a]atrim=2:12,asetpts=N/SR/TB[body];[b]atrim=0:2,asetpts=N/SR/TB[head];[body][head]acrossfade=d=2:c1=qsin:c2=qsin,volume=-6dB" -ar 22050 -c:a libvorbis -q:a 3 "$out/escalator.ogg"
