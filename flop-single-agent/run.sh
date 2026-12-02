#!/bin/bash
cd "$(dirname "$0")"
while true; do
  echo "=== [$(date '+%Y-%m-%d %H:%M:%S')] Claim & Inference Cycle ==="
  python3 claim.py
  node infer.mjs 0.8
  echo "Sleeping 300s..."
  sleep 300
done
