import CodeMirror from "codemirror";
import "codemirror/addon/mode/simple";
import "codemirror/addon/runmode/runmode";
import {notation, type EngineId} from "./engines/catalog";
import {ExpressionLexer} from "./ExpressionLexer";
import {profiles} from "./profiles/profiles";
import {Utils} from "./utils/Utils";

export const regexMode = "typescript-regexp";

const literal = "regex-literal", constant = "regex-constant", keyword = "regex-keyword", name = "regex-name";
const encoded = /\\(?:[0-7]{3}|x[\da-fA-F]{2}|u[\da-fA-F]{4}|c[A-Z])/;
const escapes = [
    {regex: encoded, token: constant},
    {regex: /\\[wWsSdDtrnvf]/, token: constant},
    {regex: /\\./, token: literal}
];
const beforeRange = /(?=-(?:[^\]\\]|\\.))/.source;

CodeMirror.defineSimpleMode(regexMode, {
    start: [
        {regex: /(\(\?<)([a-zA-Z_$][\w$]*)(>)/, token: [literal, name, literal]},
        {regex: /(\\k<)([a-zA-Z_$][\w$]*)(>)/, token: [keyword, name, keyword]},
        {regex: /\\[1-9]\d*|\\[bB]|[\^$]/, token: keyword},
        {regex: /(\[)(\^)/, token: [constant, literal], next: "set"},
        {regex: /\[/, token: constant, next: "set"},
        {regex: /\./, token: constant},
        ...escapes,
        {regex: /(\/)([dgimsuvy]+)$/, token: [literal, keyword]},
        {regex: /[^\\[(/.^$]+|./, token: literal}
    ],
    set: [
        {regex: /\]/, token: constant, next: "start"},
        {regex: new RegExp("(?:.|" + encoded.source + ")" + beforeRange), token: constant, next: "range"},
        {regex: new RegExp(/\\./.source + beforeRange), token: literal, next: "range"},
        ...escapes,
        {regex: /./, token: constant}
    ],
    range: [
        {regex: new RegExp("-" + encoded.source), token: constant, next: "set"},
        {regex: /(-)(\\.)/, token: [constant, literal], next: "set"},
        {regex: /-./, token: constant, next: "set"}
    ]
});

export function regexSpan(text: string, style?: string | null) {
    const span = document.createElement("span");
    if (style) {
        span.className = "cm-" + style;
    }
    span.textContent = text;
    return span;
}

export function highlightRegex(code: HTMLElement, expression: string, engine: EngineId = "js") {
    const {source, flags} = Utils.decomposeRegEx(expression);
    const [prefix, suffix] = notation(engine, flags);
    const decoration = (value: string) => {
        const span = regexSpan(value);
        span.className = "exp-decorator";
        return span;
    };
    code.replaceChildren(decoration(prefix));
    if (engine === "js") {
        CodeMirror.runMode(source, regexMode, (text, style) => code.append(regexSpan(text, style)));
    } else {
        const lexer = new ExpressionLexer();
        lexer.profile = profiles[engine];
        const display = prefix + source + suffix;
        let token = lexer.parse(display, prefix.length, display.length - suffix.length, flags)?.next;
        while (token && token.type !== "close") {
            const span = regexSpan(display.slice(token.i, token.i + token.l));
            span.className = "exp-" + (token.clss || token.type);
            code.append(span);
            token = token.next;
        }
    }
    code.append(decoration(suffix));
}
