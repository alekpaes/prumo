#!/bin/bash
# Envia as fotos ao ramo "simulador-fotos", sempre no lugar das anteriores. Uso: guardar.sh <pasta>
set -e
cd "$1"
rm -rf .git
git init -q -b simulador-fotos
git add -A
git -c user.name=prumo -c user.email=prumo@users.noreply.github.com commit -qm "Fotos do commit ${GITHUB_SHA::7}"
git push -qf "https://x-access-token:$GH_TOKEN@github.com/$GITHUB_REPOSITORY" simulador-fotos
