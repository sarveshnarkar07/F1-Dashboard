#!/bin/sh
# From inside WSL, probe the Windows-hosted API on 8787.
h=$(ip route show default | awk '{print $3}')
echo "host=$h"
if curl -fsS --max-time 5 "http://$h:8787/health"; then
    echo
    echo "REACHABLE"
else
    echo "UNREACHABLE"
    exit 1
fi
