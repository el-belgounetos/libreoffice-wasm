// Cuts a LibreOffice WASM build into the files the Web app downloads, one per function:
// the engine, its base, the languages and fonts of Europe, then one pack per writing.
//
// node pack.mjs --build <dir> --icu <dir> --browser <browser.js> --out <dir> --manifest <json> [--fonts <dir>]
//
// Each file is stored compressed with Brotli and served with `Content-Encoding: br`. The
// manifest pins the size and the digest of what the browser reads, once unpacked; its other
// entries are kept. This file runs alone: the public recipe holds the same copy.
import { createHash } from "node:crypto";
import {
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { parseArgs } from "node:util";
import { brotliCompressSync, constants } from "node:zlib";

const FONTS = new URL("fonts.json", import.meta.url);
const BYTES_PER_MIB = 1024 * 1024;
const FONT_FOLDER = "/instdir/share/fonts/truetype/";
const ICU_FOLDER = "/instdir/share/icu";
/** Length of the index at the head of a pack, as a little-endian number. */
const INDEX_LENGTH_BYTES = 4;

/** Fonts by pack, from the start of their file names; the first match wins. */
const FONT_PACKS = [
	[
		"fonts-europe",
		/^(Liberation|Carlito|Caladea|DejaVuSans[-.]|opens___|fc_local)/,
	],
	[
		"arabic",
		/^(Amiri|NotoKufiArabic|NotoNaskhArabic|NotoSansArabic|ReemKufi|Scheherazade)/,
	],
	["hebrew", /^(Alef|David|FrankRu|Miriam|Nachlieli|NotoS\w+Hebrew|Rubik)/],
	["more-fonts", /./],
];
/** Word rules and sort orders by pack, taken out of the common ICU data file. */
const ICU_PACKS = {
	arabic: ["coll/ar.res", "coll/fa.res", "coll/ur.res"],
	hebrew: ["coll/he.res"],
	"east-asia": [
		"brkitr/cjdict.dict",
		"coll/ja.res",
		"coll/ko.res",
		"coll/zh.res",
	],
	"other-scripts": [
		"brkitr/burmesedict.dict",
		"brkitr/khmerdict.dict",
		"brkitr/laodict.dict",
		"brkitr/thaidict.dict",
		"coll/th.res",
	],
};
/**
 * Pictures of a window that never shows: icons, splash screens, samples. The definitions of
 * the dialogs stay, since reading a commented document opens one.
 */
const WINDOW_PICTURES =
	/\/images_\w+\.zip$|\/program\/(intro|shell)|^\/android\/|\/config\/wizard\/|\/favicon/;

const { values } = parseArgs({
	options: {
		build: { type: "string" },
		icu: { type: "string" },
		browser: { type: "string" },
		out: { type: "string" },
		manifest: { type: "string" },
		fonts: { type: "string", default: join(tmpdir(), "libreoffice-fonts") },
	},
});
for (const name of ["build", "icu", "browser", "out", "manifest"]) {
	if (!values[name]) throw new Error(`--${name} is required.`);
}

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));

const packs = new Map();
function put(pack, path, bytes) {
	packs.set(pack, [...(packs.get(pack) ?? []), { path, bytes }]);
}

function sortBuild() {
	const read = (name) => readFileSync(join(values.build, name));
	const data = read("soffice.data");
	const { files } = JSON.parse(read("soffice.data.js.metadata"));
	for (const { filename, start, end } of files) {
		if (WINDOW_PICTURES.test(filename)) continue;
		const name = basename(filename);
		const pack = filename.startsWith(FONT_FOLDER)
			? FONT_PACKS.find(([, pattern]) => pattern.test(name))[0]
			: "base";
		put(pack, filename, data.subarray(start, end));
	}
	const icu = readFileSync(join(values.icu, "icudt78l.dat"));
	put("languages-europe", `${ICU_FOLDER}/icudt78l.dat`, icu);
	for (const [pack, names] of Object.entries(ICU_PACKS)) {
		for (const name of names) {
			const path = `icudt78l/${name}`;
			put(pack, `${ICU_FOLDER}/${path}`, readFileSync(join(values.icu, path)));
		}
	}
}

const contents = (files) => Buffer.concat(files.map(({ bytes }) => bytes));

/** A pack: the length of its index, the index (`[path, size]` in order), then the files. */
function packFile(files) {
	const index = Buffer.from(
		JSON.stringify(files.map(({ path, bytes }) => [path, bytes.length])),
	);
	const length = Buffer.alloc(INDEX_LENGTH_BYTES);
	length.writeUInt32LE(index.length);
	return Buffer.concat([length, index, contents(files)]);
}

/** The base in the shape the start script of Emscripten reads. */
function baseFiles(files) {
	let at = 0;
	const index = files.map(({ path, bytes }) => {
		const start = at;
		at += bytes.length;
		return { filename: path, start, end: at };
	});
	const metadata = { files: index, remote_package_size: at };
	return {
		"soffice.data": contents(files),
		"soffice.data.js.metadata": Buffer.from(JSON.stringify(metadata)),
	};
}

const compress = (bytes) =>
	brotliCompressSync(bytes, {
		params: {
			[constants.BROTLI_PARAM_QUALITY]: constants.BROTLI_MAX_QUALITY,
			[constants.BROTLI_PARAM_LGWIN]: constants.BROTLI_MAX_WINDOW_BITS,
			[constants.BROTLI_PARAM_SIZE_HINT]: bytes.length,
		},
	});

/** Fonts LibreOffice does not ship, from their publisher, checked against their digest. */
async function addFonts() {
	mkdirSync(values.fonts, { recursive: true });
	const { files } = readJson(FONTS);
	for (const [name, { pack, url, sha256: digest }] of Object.entries(files)) {
		const file = join(values.fonts, name);
		if (!existsSync(file)) {
			const response = await fetch(url);
			if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
			writeFileSync(file, Buffer.from(await response.arrayBuffer()));
		}
		const bytes = readFileSync(file);
		if (sha256(bytes) !== digest) throw new Error(`${file}: digest mismatch.`);
		put(pack, `${FONT_FOLDER}${name}`, bytes);
	}
}

sortBuild();
await addFonts();
const base = packs.get("base");
packs.delete("base");
const outputs = {
	"soffice.js": readFileSync(join(values.build, "soffice.js")),
	"soffice.wasm": readFileSync(join(values.build, "soffice.wasm")),
	...baseFiles(base),
	"browser.js": readFileSync(values.browser),
	...Object.fromEntries(
		[...packs].map(([name, files]) => [`${name}.data`, packFile(files)]),
	),
};

const { out } = values;
mkdirSync(out, { recursive: true });
for (const name of readdirSync(out)) {
	if (!Object.hasOwn(outputs, name)) rmSync(join(out, name));
}
const manifest = existsSync(values.manifest) ? readJson(values.manifest) : {};
const before = manifest.soffice ?? {};
manifest.soffice = {};
manifest.soffice_sizes = {};
manifest.soffice_download_bytes = {};
for (const [name, bytes] of Object.entries(outputs)) {
	const digest = sha256(bytes);
	const file = join(out, name);
	// The engine takes five minutes to compress: a file that did not change stays.
	const unchanged = before[name] === digest && existsSync(file);
	const packed = unchanged ? readFileSync(file) : compress(bytes);
	writeFileSync(file, packed);
	manifest.soffice[name] = digest;
	manifest.soffice_sizes[name] = bytes.length;
	manifest.soffice_download_bytes[name] = packed.length;
	console.log(
		`${name}: ${(bytes.length / BYTES_PER_MIB).toFixed(1)} MiB, ${(packed.length / BYTES_PER_MIB).toFixed(2)} MiB to download`,
	);
}
writeFileSync(values.manifest, `${JSON.stringify(manifest, null, "\t")}\n`);
console.log(`Written to ${out}.`);
