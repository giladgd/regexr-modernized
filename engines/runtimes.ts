import {readFileSync, statSync} from "node:fs";
import {join} from "node:path";
import type {EngineId} from "../src/engines/catalog.ts";

export const output = "public/assets/engines/build";
export const runtimes = {
    pcre2: {flavors: ["pcre2"], entry: "js/pcre2.js"},
    python: {flavors: ["python"], entry: "brython.min.js"},
    re2: {flavors: ["re2"], entry: "re2.wasm"},
    rust: {flavors: ["rust"], entry: "rust.wasm"},
    dotnet: {flavors: ["dotnet"], entry: "dotnet.js"},
    java: {flavors: ["java"], entry: "java.mjs"},
    ruby: {flavors: ["ruby"], entry: "ruby.wasm"},
    perl: {flavors: ["perl"], entry: "perl.wasm"},
    swift: {flavors: ["swift", "icu"], entry: "swift.wasm"},
    libc: {flavors: ["ere", "bre", "cpp", "lua"], entry: "libc.mjs"}
} as const satisfies Record<string, {flavors: readonly EngineId[], entry: string}>;

export type Runtime = keyof typeof runtimes;
export const runtimeIds = Object.keys(runtimes) as Runtime[];

export function available(runtime: Runtime) {
    const dir = join(output, runtime);
    try {
        const files: Record<string, number> = JSON.parse(readFileSync(join(dir, "files.json"), "utf8"));
        return Object.hasOwn(files, runtimes[runtime].entry) && Object.entries(files).every(([file, size]) =>
            size > 0 && statSync(join(dir, file)).size === size);
    } catch {
        return false;
    }
}
