import {engineAsset} from "./asset";
import {batchSolver, byteOffsets} from "./batch";

export async function load(engine: "bre" | "ere" | "cpp" | "lua") {
    const {default: init}: typeof import("./libc-runtime.mjs") = await import(/* @vite-ignore */ engineAsset("libc/libc.mjs"));
    const runtime = await init();
    return batchSolver((pattern, flags, subjects, all) => {
        const results = runtime.find(engine, pattern, flags, subjects, all);
        if (typeof results === "string") {
            return results;
        }
        return results.map((items, i) => {
            const text = subjects[i], toIndex = byteOffsets(text);
            return items.map(({start, end, groups}) => {
                const index = toIndex(start);
                return {index, values: [text.slice(index, toIndex(end)), ...groups]};
            });
        });
    });
}
