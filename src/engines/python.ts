import {engineAsset} from "./asset";
import {batchSolver, type Batch} from "./batch";

type Runtime = {
    unicodedb: string, VFS: {python_re: [string, string]},
    brython: (options: {debug: number, indexeddb: boolean}) => void, runPythonSource: (source: string) => void
};

export async function load() {
    const worker = self as typeof self & {
        __BRYTHON__: Runtime, regexrPython: (pattern: string, flags: string, subjects: string[], all: boolean) => string
    };
    const runtimeUrl = engineAsset("python/brython.min.js");
    const libraryUrl = engineAsset("python/brython_stdlib.js");
    Object.assign(worker, {__BRYTHON__: {}});
    await import(/* @vite-ignore */ runtimeUrl);
    Object.assign(worker, {$B: worker.__BRYTHON__});
    await import(/* @vite-ignore */ libraryUrl);
    worker.__BRYTHON__.unicodedb = await (await fetch(engineAsset("python/unicode.txt"))).text();
    // Brython 3.15 stops before trying the nonempty alternative after an empty match.
    const reModule = worker.__BRYTHON__.VFS.python_re;
    const emptyMatch = /if \(res\.start == res\.end && no_zero_width\) \{[^}]+return false/;
    reModule[1] = reModule[1].replace(emptyMatch, `while (no_zero_width && res.start === res.end) {
                        if (!res.backtrack(string, groups)) return false`);
    worker.__BRYTHON__.brython({debug: 0, indexeddb: false});
    worker.__BRYTHON__.runPythonSource(`from browser import self
import re
import json

def find(pattern, flags, subjects, all_matches):
    try:
        modes = 0
        for flag, mode in [('i', re.I), ('m', re.M), ('s', re.S), ('x', re.X)]:
            if flag in flags:
                modes |= mode
        rx = re.compile(pattern, modes)
        results = []
        for text in subjects:
            items = []
            for m in rx.finditer(text):
                items.append(dict(index=m.start(), values=[m.group(0), *m.groups()], names=m.groupdict()))
                if not all_matches:
                    break
            results.append(items)
        return json.dumps(results)
    except Exception as err:
        return json.dumps(str(err))

self.regexrPython = find`);
    return batchSolver((pattern, flags, subjects, all) => {
        const results: ReturnType<Batch> = JSON.parse(worker.regexrPython(pattern, flags, subjects, all));
        if (typeof results !== "string") {
            results.forEach((items, i) => {
                let offset = 0;
                const positions = [0];
                for (const char of subjects[i]) {
                    positions.push(offset += char.length);
                }
                items.forEach((match) => match.index = positions[match.index]);
            });
        }
        return results;
    });
}
