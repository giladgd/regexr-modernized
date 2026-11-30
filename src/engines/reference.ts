import {defaultBuffers, type EngineId} from "./catalog";

const luaTokens: Record<string, string> = {
    word: "%w", notword: "%W", digit: "%d", notdigit: "%D", whitespace: "%s", notwhitespace: "%S",
    lazy: "-", numref: "%1", group: "(ABC)", "subst_group": "%1", "subst_0match": "%0",
    luaBalanced: "%b()", luaFrontier: "%f[%a]"
};
const basicTokens: Record<string, string> = {group: "\\(ABC\\)", quant: "\\{1,3\\}"};

export function referenceToken(engine: EngineId, id: string, original?: string) {
    if (id === "subst_0match") {
        return defaultBuffers(engine).replace.slice(3, -3);
    }
    if (engine === "lua" && luaTokens[id]) {
        return luaTokens[id];
    }
    if (engine === "bre" && basicTokens[id]) {
        return basicTokens[id];
    }
    if (id === "namedgroup" && ["python", "rust", "re2"].includes(engine)) {
        return "(?P<name>ABC)";
    }
    if (id === "namedref" && engine === "python") {
        return "(?P=name)";
    }
    if (id === "subst_group" && (engine === "python" || engine === "ruby")) {
        return engine === "python" ? "\\g<1>" : "\\1";
    }
    return original;
}

export function sample(engine: EngineId, pattern: string) {
    if (["python", "rust", "re2"].includes(engine)) {
        return pattern.replaceAll("(?<name>", "(?P<name>");
    }
    if (engine === "lua") {
        return pattern.replace(/\\([wWdDsS1-9])/g, "%$1").replace(/\\([.*+?])/g, "%$1")
            .replaceAll("a+?", "a-");
    }
    if (engine === "bre" || engine === "ere") {
        pattern = pattern.replaceAll("\\w", "[[:alnum:]_]").replaceAll("\\d", "[[:digit:]]")
            .replaceAll("\\s", "[[:space:]]");
        if (engine === "bre") {
            return pattern.replace(/[(){}]/g, "\\$&").replaceAll("+", "\\{1,\\}");
        }
    }
    return pattern;
}

export function defaultPattern(engine: EngineId) {
    return engine === "lua" ? "([A-Z])[%w_]+" : sample(engine, "([A-Z])\\w+");
}

export const cheatTokens: Record<string, string[]> = {
    cheatAny: ["dot"], cheatWord: ["word", "digit", "whitespace"], cheatNotWord: ["notword", "notdigit", "notwhitespace"],
    cheatSet: ["set"], cheatNegatedSet: ["setnot"], cheatRange: ["range"], cheatStartEnd: ["bof"], cheatBoundary: ["wordboundary", "notwordboundary"],
    cheatEscape: ["escchar", "escchar", "escchar"], cheatWhitespace: ["esc_9", "esc_10", "esc_13"], cheatGroup: ["group"],
    cheatBackreference: ["numref"], cheatNonCapturing: ["noncapgroup"], cheatLookahead: ["poslookahead"], cheatNegativeLookahead: ["neglookahead"],
    cheatQuantifiers: ["star", "plus", "opt"], cheatRepeat: ["quant", "quant"], cheatBetween: ["quant"], cheatLazy: ["lazy", "lazy"], cheatAlternation: ["alt"]
};
