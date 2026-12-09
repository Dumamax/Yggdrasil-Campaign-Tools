#!/bin/bash
# runbatch.sh <label-prefix> <width> <height> <touch 0|1> <dm|player> <parallel> view...
# Starts the local server if needed, then crawls each view in its own process.
cd "$(dirname "$0")"; mkdir -p logs
curl -s -o /dev/null localhost:8765/dist/Yggdrasil-Guild-Hall.html || (cd ../.. && nohup python3 -m http.server 8765 >/dev/null 2>&1 &) ; sleep 1
P=$1; W=$2; H=$3; M=$4; MODE=$5; N=$6; shift 6
for v in "$@"; do
  while [ $(pgrep -fc "^node crawl.js") -ge $N ]; do sleep 5; done
  (VIEWS=$v timeout 3000 node crawl.js $P-$v $W $H $M $MODE 1 > logs/$P-$v.log 2>&1 &)
  sleep 2
done
while [ $(pgrep -fc "^node crawl.js") -gt 0 ]; do sleep 10; done
echo ALLDONE
