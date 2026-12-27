#!/bin/sh
# Letölthető csomag készítése. Használat: ./package.sh <linux|windows> <kicsomagolt Node.js mappa>
set -e
cd "$(dirname "$0")"
OS=$1; NODE=$2; N=selejtes-kiserletek
case "$OS" in linux|windows) ;; *) echo "Használat: ./package.sh <linux|windows> <kicsomagolt Node.js mappa>" >&2; exit 1;; esac
D=release/$OS/$N
[ -f dist/server.cjs ] || node build.mjs
rm -rf "release/$OS"; mkdir -p "$D/node" "$D/licencek"
cp -r dist/. "$D/"
cp packaging/OLVASS-EL.txt "$D/"
cp "$NODE/LICENSE" "$D/node/"
for m in ws qrcode dijkstrajs pngjs three nosleep.js @fontsource/sofia-sans @fontsource/sofia-sans-extra-condensed; do
  for f in LICENSE LICENSE.md license LICENCE; do
    if [ -f "node_modules/$m/$f" ]; then cp "node_modules/$m/$f" "$D/licencek/$(basename "$m").txt"; break; fi
  done
done
if [ "$OS" = windows ]; then
  cp "$NODE/node.exe" "$D/node/"; cp packaging/*.bat "$D/"
  (cd release/windows && python3 -c "import shutil; shutil.make_archive('../Selejtes-Windows', 'zip', '.', '$N')")
else
  cp "$NODE/bin/node" "$D/node/"; cp packaging/inditas.sh "$D/"; chmod +x "$D/inditas.sh" "$D/node/node"
  tar -C release/linux -czf release/Selejtes-Linux.tar.gz $N
fi
echo "Kész: release/"
