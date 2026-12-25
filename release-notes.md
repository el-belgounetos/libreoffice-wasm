LibreOffice 26.8.4.1 compiled to WebAssembly: Writer, Calc and Impress without a window, cut into files a Web page downloads as it needs them.

**Licence and sources (MPL 2.0).** These files are an executable form of LibreOffice, distributed under the [Mozilla Public License 2.0](https://www.mozilla.org/en-US/MPL/2.0/). Their source code is available free of charge:

- LibreOffice: [tag `libreoffice-26.8.4.1`](https://github.com/LibreOffice/core/tree/libreoffice-26.8.4.1), and the bundled libraries listed in its [`download.lst`](https://github.com/LibreOffice/core/blob/libreoffice-26.8.4.1/download.lst);
- our changes and the build recipe: [this repository at this tag](https://github.com/el-belgounetos/libreoffice-wasm/tree/{tag});
- `browser.js`: [`@matbee/libreoffice-converter` 2.7.2](https://github.com/matbeedotcom/libreoffice-document-converter/tree/v2.7.2), unmodified, MPL 2.0.

The libraries and fonts bundled with LibreOffice keep their own licences, listed in its [notices](https://github.com/LibreOffice/core/tree/libreoffice-26.8.4.1/readlicense_oo/license). The Noto fonts added to `east-asia.data` and `other-scripts.data` are under the [SIL Open Font License 1.1](https://openfontlicense.org/).

This project is not affiliated with The Document Foundation. LibreOffice is a trademark of The Document Foundation.

**Files.** Each file is compressed with Brotli: serve it with `Content-Encoding: br`, or decompress it first.

Compiled and packed by the [Build workflow](https://github.com/el-belgounetos/libreoffice-wasm/actions/workflows/build.yml). SHA-256 of the files as published:

