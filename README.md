# LibreOffice for the browser: patch and build recipe

A short patch on the official LibreOffice 26.8.4.1 sources, and the scripts that build Writer, Calc and Impress as WebAssembly without a window. JavaScript drives the engine through LibreOfficeKit, inside a Web Worker. This repository holds the exact changes behind the binaries; the files ready to serve are in its [releases](https://github.com/el-belgounetos/libreoffice-wasm/releases).

| | Version |
|---|---|
| LibreOffice | [`libreoffice-26.8.4.1`](https://github.com/LibreOffice/core/tree/libreoffice-26.8.4.1) |
| Emscripten | 4.0.10 |

## Build

On Linux (WSL works), with about 40 GB free. The first build took 1 h 20 on 14 cores.

```bash
git clone --depth 1 --branch libreoffice-26.8.4.1 https://github.com/LibreOffice/core lo
source emsdk/emsdk_env.sh
bash build.sh lo out
```

`out/engine` receives `soffice.js`, `soffice.wasm`, `soffice.data` and its metadata; `out/icu` the language tables. Then cut them into the files a page downloads as it needs them, compressed with Brotli:

```bash
node pack.mjs --build out/engine --icu out/icu --browser browser.js --out files --manifest files.json
```

`browser.js` is `dist/browser.js` of the npm package `@matbee/libreoffice-converter` 2.7.2. `files.json` holds the size and the SHA-256 of each file.

The [Build workflow](.github/workflows/build.yml) runs the same steps on a machine of GitHub, from nothing. It took 1 h 51 for the release 0.1; a second job takes over from the first if time ever runs out.

## What the patch changes

- **C functions for JavaScript.** The names of [`@matbee/libreoffice-converter`](https://github.com/matbeedotcom/libreoffice-document-converter), whose `browser.js` drives this engine unchanged, plus seven: trim the memory, set a password, version, known formats, extract, allow a repair, tell whether one took place.
- **No silent repair.** A damaged package is refused unless the caller allows its repair, and the caller can ask whether it was repaired.
- **Exceptions in the bundled libraries.** They were built without exception catching, so their first exception aborted the engine (any `.vsdx`, for instance).
- **HTML export without the form components**, which a build without database connectivity does not have.
- **CSV export without a dialog**, since nobody can answer one.
- **JPEG** in the format tables of LibreOfficeKit.
- **Memory and threads.** 512 MiB at the start, 4 GiB at most, 16 threads ready beforehand.
- **The JavaScript bridge to the whole UNO API is left out.** It is not used here.

`build.sh` also links an empty ICU data library: the tables are read from the virtual disk, and `icu-europe.sh` separates the languages of Europe from the other word dictionaries.

## Start

Set these in the Emscripten environment before the engine starts:

- `SAL_LOK_OPTIONS=unipoll` keeps the work in the calling thread. Without it every file read waits for another thread.
- `ICU_DATA=/instdir/share/icu`, the folder where the page puts the language tables.
- `MAX_CONCURRENCY=1` bounds the worker threads.

The page must be cross-origin isolated (`COOP` and `COEP` headers), as the engine uses shared memory.

## Licences

The changes to LibreOffice files are under the [Mozilla Public License 2.0](LICENSE-MPL-2.0). The file the patch adds, `desktop/source/lib/lok_exports.inc`, and the scripts are under the [MIT licence](LICENSE).

This project is not affiliated with The Document Foundation. LibreOffice is a trademark of The Document Foundation.
