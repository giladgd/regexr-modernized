import {Utils} from "../utils/Utils";
import type {SolveRequest, SolveResult} from "../types";
import type {EngineId} from "./catalog";

export type Capture = string | null;
export type NativeMatch = {index: number, values: Capture[], names?: Record<string, Capture>, replacement?: string | null};
export type Matcher = {find: (text: string, all: boolean) => NativeMatch[], dispose?: () => void};
export type Compile = (pattern: string, flags: string) => Matcher;

function expand(input: string, engine: EngineId, match: NativeMatch, text: string) {
    if (match.replacement != null) {
        const tokens = engine === "java" || engine === "icu" ? /\\.|\$(?:\d|\{)/gs : /\$\$|\$[\w{&`'+_]/g;
        const referenced = Array.from(input.matchAll(tokens)).some(([token]) => token[0] === "$" && token !== "$$");
        return {referenced, output: match.replacement};
    }
    let referenced = false;
    const value = (key: string) => {
        referenced = true;
        return (match.names && Object.hasOwn(match.names, key) ? match.names[key] : /^\d+$/.test(key) ? match.values[Number(key)] : "") ?? "";
    };
    let output: string;
    if (engine === "pcre2") {
        output = input.replace(/\\([\\$])|(?:\\|\$)(\d{1,2})|\$\{(\d{1,2})\}/g,
            (token, literal, num, braced) => literal ?? value(num ?? braced));
    } else if (engine === "python") {
        output = input.replace(/\\(?:g<([^>]+)>|([1-9]\d*)|(\\))/g, (token, key, num, slash) => slash ?? value(key ?? num));
    } else if (engine === "ruby") {
        output = input.replace(/\\(?:k<([^>]+)>|([0-9&`'+\\]))/g, (token, name, key) => {
            if (name) {
                return value(name);
            }
            if (key === "\\") {
                return "\\";
            }
            referenced = true;
            if (key === "`" || key === "'") {
                return key === "`" ? text.slice(0, match.index) : text.slice(match.index + match.values[0]!.length);
            }
            return key === "+" ? match.values.slice(1).filter((s) => s !== null)
                .pop() ?? "" : value(key === "&" ? "0" : key);
        });
    } else if (engine === "perl") {
        output = input.replace(/\$(?:\+\{(\w+)\}|\{(\w+)\}|(\d+)|([$&`'+_]))/g, (token, perlName, name, digits, symbol) => {
            if (symbol === "$") {
                return "$";
            }
            if (symbol === "`" || symbol === "'" || symbol === "_" || symbol === "+") {
                referenced = true;
                return symbol === "`" ? text.slice(0, match.index) : symbol === "'" ? text.slice(match.index + match.values[0]!.length) :
                    symbol === "_" ? text : match.values.slice(1).filter((s) => s !== null)
                        .pop() ?? "";
            }
            const key = perlName ?? name ?? digits ?? "0";
            return value(key);
        });
    } else if (engine === "lua") {
        output = input.replace(/%([%0-9])/g, (token, key) => (key === "%" ? "%" : value(key)));
    } else if (engine === "cpp") {
        output = input.replace(/\$(\$|&|\d{1,2}|`|')/g, (token, key) => {
            if (key === "$") {
                return "$";
            }
            referenced = true;
            return key === "`" ? text.slice(0, match.index) : key === "'" ? text.slice(match.index + match.values[0]!.length)
                : value(key === "&" ? "0" : key);
        });
    } else {
        output = input.replace(/\$(?:\$|\{(\w+)\}|(\w+))/g, (token, braced, key) => (token === "$$" ? "$" : value(braced ?? key)));
    }
    return {output, referenced};
}

export function toolInput(input: string) {
    return input.replace(/\\(?:\\|[nrt]|u[0-9a-f]{4})/gi, (part) => (part === "\\\\" ? part : Utils.unescSubstStr(part)));
}

export function solveNative(request: SolveRequest, compile: Compile, start = performance.now()): SolveResult {
    const result: SolveResult = {mode: request.mode, matches: [], time: null};
    let regex: Matcher | undefined;
    try {
        regex = compile(request.pattern, request.flags.replace("g", ""));
        if (request.mode === "tests") {
            for (const test of request.tests) {
                const [match] = regex.find(test.text, false);
                result.matches.push({id: test.id, i: match?.index ?? -1, l: match?.values[0]?.length ?? 0});
            }
        } else {
            const {text, tool, flags, engine} = request;
            const all = flags.includes("g");
            const items = regex.find(text, all || tool.id === "list");
            result.matches = (all ? items : items.slice(0, 1)).map(({index, values}, num) => ({
                i: index, l: values[0]!.length, num, groups: values.slice(1).map((s) => ({s: s ?? undefined}))
            }));
            if (tool.id === "replace" || tool.id === "list") {
                const input = toolInput(tool.input || "");
                let offset = 0, output = "";
                for (const match of items) {
                    const {output: part, referenced} = expand(input, engine, match, text);
                    if (tool.id === "replace") {
                        output += text.slice(offset, match.index) + part;
                        offset = match.index + match.values[0]!.length;
                    } else if (referenced) {
                        output += part;
                    } else {
                        output += (match === items[0] ? "" : part) + match.values[0];
                    }
                }
                result.tool = {id: tool.id, result: output + (tool.id === "replace" ? text.slice(offset) : "")};
            }
        }
        result.time = performance.now() - start;
    } catch (error) {
        const offset = error instanceof Error && "offset" in error && typeof error.offset === "number" ? error.offset : undefined;
        result.error = {id: "regexparse", message: error instanceof Error ? error.message : String(error), offset};
    } finally {
        regex?.dispose?.();
    }
    return result;
}
