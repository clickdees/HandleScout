#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
if [[ ! -f .env ]]; then cp .env.example .env; fi
if [[ ! -d node_modules ]]; then
  echo "Installing HandleScout dependencies..."
  npm install
fi
echo "Starting HandleScout at http://127.0.0.1:5173"
npm run dev
