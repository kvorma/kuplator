#!/bin/sh

build=$(git log --pretty=format:"%h %ad%n" -1)

echo "export const BUILD = '$build'" > src/buildString.ts

