import {solveNative, toolInput, type NativeMatch} from "./matcher";
import type {SolveRequest} from "../types";

export type Batch = (pattern: string, flags: string, subjects: string[], all: boolean, template: string | null) => NativeMatch[][] | string;

export function batchSolver(find: (...args: Parameters<Batch>) => ReturnType<Batch> | Promise<ReturnType<Batch>>) {
    return async (request: SolveRequest) => {
        const start = performance.now();
        const subjects = request.mode === "text" ? [request.text] : request.tests.map((test) => test.text);
        const template = request.mode === "text" && (request.tool.id === "list" || request.tool.id === "replace") ? toolInput(request.tool.input ?? "") : null;
        const all = request.mode === "text" && (request.flags.includes("g") || request.tool.id === "list");
        const results = await find(request.pattern, request.flags.replace("g", ""), subjects, all, template);
        return solveNative(request, () => {
            if (typeof results === "string") {
                throw new Error(results);
            }
            let next = 0;
            return {find: () => results[next++]};
        }, start);
    };
}

export function byteOffsets(text: string) {
    const offsets = new Map([[0, 0]]);
    let bytes = 0, units = 0;
    for (const char of text) {
        const cp = char.codePointAt(0)!;
        bytes += cp < 128 ? 1 : cp < 2048 ? 2 : cp < 65536 ? 3 : 4;
        units += char.length;
        offsets.set(bytes, units);
    }
    return (offset: number) => {
        const index = offsets.get(offset);
        if (index === undefined) {
            throw new Error("The engine matched part of a UTF-8 character.");
        }
        return index;
    };
}
