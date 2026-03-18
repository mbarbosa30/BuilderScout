#!/bin/bash
set -e

npm install --legacy-peer-deps

npx drizzle-kit migrate
