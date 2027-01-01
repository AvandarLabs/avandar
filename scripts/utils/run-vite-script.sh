#!/bin/bash

# Run page conversion without loading repository environment files.
if [[ "${1#./}" == "scripts/dataPages/convertDataPagesDryRun.ts" ]]; then
  vite-node --config ./scripts/dataPages/convertDataPagesDryRun.vite.config.ts "$@"
else
  vite-node --config ./vite.script.config.ts "$@"
fi
