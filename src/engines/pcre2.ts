import {engineAsset} from "./asset";
import type {Compile} from "./matcher";

export async function load(): Promise<Compile> {
    const {createPCRE2, FLAGS}: typeof import("pcre2-wasm") = await import(/* @vite-ignore */ engineAsset("pcre2/js/pcre2.js"));
    const runtime = await createPCRE2();
    const options: Record<string, number> = {i: FLAGS.CASELESS, m: FLAGS.MULTILINE, s: FLAGS.DOTALL,
        x: FLAGS.EXTENDED, U: FLAGS.UNGREEDY, u: FLAGS.UTF | FLAGS.UCP};
    return (pattern, flags) => {
        const regex = runtime.compile(pattern, [...flags].reduce((mask, flag) => mask | (options[flag] ?? 0), 0));
        return {
            find(text, all) {
                const first = all ? null : regex.match(text);
                return (all ? regex.matchAll(text) : first ? [first] : []).map((match) => {
                    if (!text.startsWith(match.match, match.index)) {
                        throw new Error("The engine matched part of a UTF-8 character.");
                    }
                    return {index: match.index, values: [match.match, ...match.groups], names: match.namedGroups};
                });
            },
            dispose: () => regex.destroy()
        };
    };
}
