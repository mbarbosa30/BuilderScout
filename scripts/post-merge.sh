#!/bin/bash
set -e

npm install --legacy-peer-deps

echo "no" | npx drizzle-kit push --force 2>&1 || true
