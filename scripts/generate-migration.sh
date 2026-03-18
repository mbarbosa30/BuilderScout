#!/bin/bash
set -e

# Run after making schema changes in shared/schema.ts to produce a new migration file.
# The generated SQL file will appear in ./migrations/ and should be committed to the repo.
npx drizzle-kit generate
