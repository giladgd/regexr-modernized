import {File, OpenFile, WASI} from "@bjorn3/browser_wasi_shim";
import {batchSolver, byteOffsets} from "./batch";
import {engineAsset} from "./asset";
import type {NativeMatch} from "./matcher";

export async function load(engine: "re2" | "rust" | "swift" | "icu") {
    const runtime = engine === "icu" ? "swift" : engine;
    const response = await fetch(engineAsset(runtime + "/" + runtime + ".wasm"));
    if (!response.ok) {
        throw new Error(response.statusText);
    }
    const module = await WebAssembly.compile(await response.arrayBuffer());
    const encoder = new TextEncoder(), decoder = new TextDecoder();
    return batchSolver((pattern, flags, subjects, all, template) => {
        const input = new File(encoder.encode(JSON.stringify({engine, pattern, flags, subjects, all, template})));
        const output = new File([]), errors = new File([]);
        const wasi = new WASI([], [], [input, output, errors].map((file) => new OpenFile(file)));
        const instance = new WebAssembly.Instance(module, {"wasi_snapshot_preview1": wasi.wasiImport});
        const code = wasi.start({exports: instance.exports as {memory: WebAssembly.Memory, _start: () => void}});
        if (code) {
            throw new Error(decoder.decode(errors.data));
        }
        const results: NativeMatch[][] | string = JSON.parse(decoder.decode(output.data));
        if (typeof results !== "string") {
            results.forEach((matches, i) => {
                const toIndex = byteOffsets(subjects[i]);
                matches.forEach((match) => match.index = toIndex(match.index));
            });
        }
        return results;
    });
}
