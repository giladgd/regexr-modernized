# Browser runtimes

Run `npm run engines:buildAll:docker` from the repository root with Node.js 24+ and Docker. The first run installs the toolchains in a local image. Later runs reuse it until the Dockerfile changes. The container reads the checked-out sources and package lock, installs its own Linux npm dependencies, and writes the runtimes into `public/assets/engines/build/`.

To use installed toolchains instead, run `npm ci`, then `npm run engines:buildAll` or `npm run engines:build`. Both build the ten independent runtimes in parallel. To build one flavor, use its script from the table. Flavors that share a runtime become available together.

| Flavors | npm script | Local prerequisites |
| --- | --- | --- |
| ECMAScript | `engines:build:js` | Provided by the browser |
| PCRE2, Python, Ruby, Perl | `engines:build:pcre2`, `engines:build:python`, `engines:build:ruby`, `engines:build:perl` | Project npm dependencies |
| Go (RE2) | `engines:build:re2` | Go with WASI Preview 1 support |
| Rust | `engines:build:rust` | Cargo and the Rust `wasm32-wasip1` target |
| POSIX BRE/ERE, C++ ECMAScript, Lua | `engines:build:bre`, `engines:build:ere`, `engines:build:cpp`, `engines:build:lua` | Emscripten, GNU Make, curl, tar and sha256sum |
| Java | `engines:build:java` | JDK 21 and Maven |
| .NET | `engines:build:dotnet` | .NET 10 SDK and its `wasm-tools` workload |
| Swift, ICU | `engines:build:swift`, `engines:build:icu` | Swift 6.4.3 and its matching WebAssembly SDK, with `SWIFT_WASM_SDK` set to the SDK's `wasm32-unknown-wasip1` directory |

Vite serves the generated files in development and includes them in the production build. The picker lists the available flavors. With `CI=true`, a production build requires every runtime. GitHub Actions builds one artifact per runtime in parallel and assembles them before building and testing the website. Only selecting a flavor downloads its runtime in the browser.

ECMAScript uses the browser. npm supplies PCRE2, Brython, CRuby and Perl. The application passes patterns as data to each engine. POSIX and C++ use the C locale. C++ and Lua operate on UTF-8 bytes. The editor reports a range error for a match ending inside a character.

The engine picker accepts the raw pattern. The dimmed prefix and suffix show representative host notation. The global option controls iteration even for engines whose APIs have no global modifier. Replacement and List use the selected flavor's conventions. POSIX and Swift accept RegExr templates with `$0`, numbered captures, and `$$`. Swift also accepts named captures. List treats a template with no capture references as a separator. Input text and saved patterns never leave the browser.

The Python engine uses Brython 3.15.0, entirely in JavaScript. Its adapter adjusts empty-match backtracking to reproduce CPython’s successive empty and nonempty matches at one position. The Java engine uses TeaVM 0.17.0’s implementation of `java.util.regex`. The language lists describe shared syntax. Julia and PHP have different host conventions, R’s default mode uses extended expressions and `perl=TRUE` selects PCRE, and Erlang uses PCRE2 starting with OTP 28. Ruby uses its own `m` modifier for dotall. ICU uses Foundation's string replacement templates. The application runs Perl patterns with embedded Perl code evaluation disabled.

## Browser measurements

These measurements come from a local static build in desktop Chromium. Each row used a new browser context and a dedicated worker. Download size is the gzip size of the worker and requested engine files. Time includes runtime initialization and a warm-up compile on localhost. The last column is V8's used JavaScript heap at readiness. Wasm linear memory and the rest of the browser process are outside that figure.

| Engine | Gzip download | Ready | JavaScript heap |
| --- | ---: | ---: | ---: |
| ECMAScript | 2 KiB | 5 ms | 0.3 MiB |
| PCRE2 | 115 KiB | 26 ms | 1.4 MiB |
| Python | 1,611 KiB | 249 ms | 29.3 MiB |
| Go (RE2) | 989 KiB | 75 ms | 0.6 MiB |
| .NET | 1,317 KiB | 151 ms | 1.9 MiB |
| Java | 46 KiB | 18 ms | 1.0 MiB |
| Rust | 367 KiB | 31 ms | 0.5 MiB |
| Ruby | 8,909 KiB | 508 ms | 1.2 MiB |
| POSIX ERE | 179 KiB | 26 ms | 1.0 MiB |
| POSIX BRE | 179 KiB | 26 ms | 1.0 MiB |
| C++ ECMAScript | 179 KiB | 30 ms | 1.0 MiB |
| ICU | 18,785 KiB | 421 ms | 2.5 MiB |
| Swift | 18,785 KiB | 423 ms | 2.5 MiB |
| Perl | 7,518 KiB | 308 ms | 0.7 MiB |
| Lua patterns | 179 KiB | 26 ms | 1.0 MiB |

Swift and ICU share a single asset. POSIX BRE, POSIX ERE, C++ ECMAScript and Lua also share an asset. Runtime and library notices ship in `public/assets/engines/licenses`.
