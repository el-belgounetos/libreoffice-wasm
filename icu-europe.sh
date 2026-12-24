#!/usr/bin/env bash
# Splits the ICU tables: the languages of Europe in one file, the word dictionaries and the sort
# orders of the other writings as loose files to load on demand.
#   bash icu-europe.sh <LibreOffice checkout> <out>
set -euo pipefail
source=$(cd "$1" && pwd)
mkdir -p "$2"
out=$(cd "$2" && pwd)
tools=$source/workdir_for_build/UnpackedTarball/icu/source
export LD_LIBRARY_PATH=$tools/lib
icupkg=$tools/bin/icupkg
tables=$source/workdir/UnpackedTarball/icu/source/data/in/icudt78l.dat
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir "$work/all"
"$icupkg" -x '*' -d "$work/all" "$tables"

languages='en|en_US|en_US_POSIX|en_GB|en_150|en_001|fr|de|es|it|pt|nl|pl|cs|sk|sl|hr|sr|bs|mk|bg|ro|hu|el|fi|sv|da|nb|nn|no|is|et|lv|lt|ga|cy|gd|mt|sq|tr|uk|ru|be|ca|gl|eu|lb|fo|rm|br|oc|de__PHONEBOOK|es__TRADITIONAL'
common='root|res_index|pool|supplementalData|metaZones|timezoneTypes|windowsZones|zoneinfo64|likelySubtags|numberingSystems|plurals|pluralRanges|metadata|keyTypeData|icustd|icuver|currencyNumericCodes|genderList|dayPeriods|grammaticalFeatures|units|tzdbNames'
kept="($common|$languages)(_[A-Z][a-z]{3})?(_([A-Z]{2}|[0-9]{3}))?\.res"
(cd "$work/all" && find . -type f -printf '%P\n' | sort) > "$work/every.txt"
{
	# Character sets and the names of languages, regions, units and currencies: the engine has its own.
	grep -E '\.cnv$|^(lang|region|unit|zone|curr|rbnf|translit)/|^brkitr/(cjdict|burmesedict|khmerdict|laodict|thaidict)' "$work/every.txt" \
		| grep -vE '^(lang|region|unit|zone|curr|rbnf)/(root|res_index|pool|supplementalData)\.res$'
	grep -E '^[^/]*\.res$' "$work/every.txt" | grep -vE "^$kept$"
	grep '^coll/' "$work/every.txt" | grep -vE "^coll/(ucadata.*|$kept)$"
} | sort -u > "$work/remove.txt"
"$icupkg" --ignore-deps -r "$work/remove.txt" "$tables" "$out/icudt78l.dat"

mkdir -p "$out/icudt78l/brkitr" "$out/icudt78l/coll"
cp "$work"/all/brkitr/*.dict "$out/icudt78l/brkitr/"
for language in ja ko zh th ar he fa ur; do
	cp "$work/all/coll/$language.res" "$out/icudt78l/coll/"
done
