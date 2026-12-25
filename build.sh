#!/usr/bin/env bash
# Builds the LibreOffice engine of the Web app on Linux, then its ICU tables. See README.md.
#   bash build.sh <LibreOffice checkout> <out>
# Needs Emscripten 4.0.10, active in this shell, and about 40 GB.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
source=$(cd "$1" && pwd)
mkdir -p "$2"
out=$(cd "$2" && pwd)
cd "$source"

if [ ! -f config_host.mk ]; then
	git apply "$here/libreoffice-26.8.4.1.patch"
	cp "$here/autogen.input" autogen.input
	./autogen.sh
fi
# About a hundred archives of other projects: a server that drops one is asked again.
for attempt in 1 2 3; do
	make fetch && break
	[ "$attempt" -lt 3 ]
done
make

# The language tables become a file of the virtual disk (ICU_DATA): link the empty library.
icu=workdir/UnpackedTarball/icu/source
if [ ! -f $icu/lib/libicudata.full.a ]; then
	cp $icu/lib/libicudata.a $icu/lib/libicudata.full.a
	cp $icu/stubdata/libicudata.a $icu/lib/libicudata.a
	rm -f instdir/program/soffice.js instdir/program/soffice.wasm
	make
fi

mkdir -p "$out/engine"
for file in soffice.js soffice.wasm soffice.data soffice.data.js.metadata; do
	cp "instdir/program/$file" "$out/engine/"
done
bash "$here/icu-europe.sh" "$source" "$out/icu"
