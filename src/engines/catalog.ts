export const languageNames = {
    bash: "Bash",
    c: "C",
    clojure: "Clojure",
    cplusplus: "C++",
    crystal: "Crystal",
    csharp: "C#",
    dart: "Dart",
    elixir: "Elixir",
    erlang: "Erlang",
    fsharp: "F#",
    go: "Go",
    groovy: "Groovy",
    java: "Java",
    javascript: "JavaScript",
    julia: "Julia",
    "kotlin-js": "Kotlin/JS",
    "kotlin-jvm": "Kotlin/JVM",
    lua: "Lua",
    luau: "Luau",
    objectivec: "Objective-C",
    perl: "Perl",
    php: "PHP",
    powershell: "PowerShell",
    python: "Python",
    r: "R",
    ruby: "Ruby",
    rust: "Rust",
    scala: "Scala",
    swift: "Swift",
    "swift-foundation": "Swift Foundation",
    typescript: "TypeScript",
    visualbasic: "VB.NET"
} as const;

export const engines = {
    js: ["ECMAScript", ["javascript", "typescript", "dart", "kotlin-js"]],
    pcre2: ["PCRE2", ["php", "julia", "elixir", "erlang", "crystal", "r"]],
    re2: ["RE2", ["go"]],
    rust: ["Rust", ["rust"]],
    python: ["Python", ["python"]],
    dotnet: [".NET", ["csharp", "fsharp", "visualbasic", "powershell"]],
    java: ["Java", ["java", "kotlin-jvm", "scala", "groovy", "clojure"]],
    ruby: ["Ruby / Onigmo", ["ruby"]],
    perl: ["Perl", ["perl"]],
    swift: ["Swift", ["swift"]],
    icu: ["ICU", ["objectivec", "swift-foundation"]],
    ere: ["POSIX ERE", ["c", "cplusplus", "bash", "r"]],
    bre: ["POSIX BRE", ["c", "cplusplus"]],
    cpp: ["C++ ECMAScript", ["cplusplus"]],
    lua: ["Lua patterns", ["lua", "luau"]]
} as const satisfies Record<string, readonly [string, readonly (keyof typeof languageNames)[]]>;

export type EngineId = keyof typeof engines;

export function readEngine(value?: string | null): EngineId {
    return value === "pcre" ? "pcre2" : value && Object.hasOwn(engines, value) ? value as EngineId : "js";
}

export function notation(engine: EngineId, flags: string): [string, string] {
    const options = flags.replace("g", "");
    switch (engine) {
        case "js": return ["/", "/" + flags];
        case "pcre2": return ["/", "/" + options];
        case "python": {
            const names: Record<string, string> = {i: "IGNORECASE", m: "MULTILINE", s: "DOTALL", x: "VERBOSE"};
            const modifiers = [...options].map((flag) => "re." + names[flag]).join(" | ");
            return ['re.compile(r"', '"' + (modifiers ? ", " + modifiers : "") + ")"];
        }
        case "re2": return ["regexp.MustCompile(`" + (options ? "(?" + options + ")" : ""), "`)"];
        case "rust": return ['Regex::new(r"' + (options ? "(?" + options + ")" : ""), '")'];
        case "perl": return ["m{", "}" + flags];
        case "ruby": return ["/", "/" + options];
        case "swift": return ['Regex(#"' + (options ? "(?" + options + ")" : ""), '"#)'];
        case "icu": return ['NSRegularExpression(pattern: #"' + (options ? "(?" + options + ")" : ""), '"#)'];
        case "dotnet": return ['new Regex(@"' + (options ? "(?" + options + ")" : ""), '")'];
        case "java": return ['Pattern.compile("' + (options ? "(?" + options + ")" : ""), '")'];
        case "cpp": return ['std::regex(R"(', ')"' + (options.includes("i") ? ", std::regex::icase" : "") + ")"];
        case "lua": return ['string.find(text, "', '")'];
        case "ere":
        case "bre": {
            const args = [engine === "ere" ? "REG_EXTENDED" : "", options.includes("i") ? "REG_ICASE" : "",
                options.includes("m") ? "REG_NEWLINE" : ""].filter(Boolean).join(" | ");
            return ["", args ? "  " + args : ""];
        }
    }
}

export function defaultBuffers(engine: EngineId) {
    const forms: Partial<Record<EngineId, string>> = {js: "$&", cpp: "$&", perl: "$&", python: "\\g<0>", lua: "%0", ruby: "\\0"};
    const whole = forms[engine] ?? "$0";
    return {replace: "<< " + whole + " >>", list: whole + "\\n"};
}
