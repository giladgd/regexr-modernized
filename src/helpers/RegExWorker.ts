import {engineAsset} from "../engines/asset";
import {solve} from "./solve";
import type {Batch} from "../engines/batch";
import type {EngineId} from "../engines/catalog";
import type {SolveRequest, SolveResult} from "../types";

type Solver = (request: SolveRequest) => SolveResult | Promise<SolveResult>;

async function load(engine: EngineId): Promise<Solver> {
    switch (engine) {
        case "js": return solve;
        case "pcre2": {
            const {load} = await import("../engines/pcre2");
            const {solveNative} = await import("../engines/matcher");
            const compile = await load();
            return (request) => solveNative(request, compile);
        }
        case "python": return (await import("../engines/python")).load();
        case "java": {
            const {find}: {find: (...args: Parameters<Batch>) => string} = await import(/* @vite-ignore */ engineAsset("java/java.mjs"));
            const {batchSolver} = await import("../engines/batch");
            return batchSolver((...args) => JSON.parse(find(...args)));
        }
        case "ruby": return (await import("../engines/ruby")).load();
        case "perl": return (await import("../engines/perl")).load();
        case "dotnet": return (await import("../engines/dotnet")).load();
        case "swift":
        case "icu":
        case "rust":
        case "re2": return (await import("../engines/wasi")).load(engine);
        case "ere":
        case "bre":
        case "cpp":
        case "lua": return (await import("../engines/libc")).load(engine);
    }
}

let solver: Solver;
self.onmessage = async (event: MessageEvent<EngineId | SolveRequest>) => {
    if (typeof event.data === "string") {
        try {
            solver = await load(event.data);
            if (event.data !== "js") {
                const check = await solver({engine: event.data, pattern: "a", flags: "", mode: "tests", tests: []});
                if (check.error) {
                    throw new Error(check.error.message);
                }
            }
            self.postMessage("ready");
        } catch (error) {
            self.postMessage({loadError: String(error)});
        }
    } else {
        try {
            self.postMessage(await solver(event.data));
        } catch (error) {
            self.postMessage({mode: event.data.mode, matches: [], time: null, error: {id: "regexparse", message: String(error)}});
        }
    }
};
