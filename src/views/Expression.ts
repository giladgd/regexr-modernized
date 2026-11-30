/*
RegExr: Learn, Build, & Test RegEx
Copyright (C) 2017  gskinner.com, inc.
Modifications (C) 2026 Gilad S.

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU General Public License as published by
the Free Software Foundation, either version 3 of the License, or
(at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
GNU General Public License for more details.

You should have received a copy of the GNU General Public License
along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

import {notation} from "../engines/catalog";
import {defaultPattern} from "../engines/reference";
import {lang} from "../lang/language";
import {DOMUtils as $} from "../utils/DOMUtils";
import {CMUtils} from "../utils/CMUtils";
import {Utils} from "../utils/Utils";

import {List} from "../controls/List";
import {ExpressionLexer} from "../ExpressionLexer";
import {regexMode} from "../regexMode";
import {EventDispatcher} from "../events/EventDispatcher";
import {app} from "../app";
import {initEnginePicker} from "./EnginePicker";
import {ExpressionHighlighter} from "./ExpressionHighlighter";
import {ExpressionHover} from "./ExpressionHover";
import type {RegexError} from "../types";



export class Expression extends EventDispatcher {
    public el: HTMLElement;
    private prefix = "/";
    private suffix = "/g";
    private nativeMark?: CodeMirror.TextMarker;
    private nativeError?: RegexError;
    private options = "g";
    private defaultPattern = defaultPattern(app.flavor.value);
    private decorators: CodeMirror.TextMarker[] = [];
    private decorating = false;
    public lexer: ExpressionLexer;
    public editorEl!: HTMLElement;
    public editor!: CodeMirror.Editor;
    public errorEl!: HTMLElement;
    public highlighter!: ExpressionHighlighter;
    public hover!: ExpressionHover;
    public flagsBtn!: HTMLElement;
    public flagsEl!: HTMLElement;
    public flagsList!: List;
    private showAllMatches!: HTMLButtonElement;

    public constructor(el: HTMLElement) {
        super();
        this.el = el;
        this.lexer = new ExpressionLexer();

        this._initUI(el);
        app.flavor.on("change", () => this._onFlavorChange());
        this._onFlavorChange();
    }

    public set value(expression: string | undefined) {
        const regex = Utils.decomposeRegEx(expression ?? this.defaultPattern);
        this.display(regex.source, app.flavor.validateOptions(regex.flags));
    }

    public get value(): string {
        return "/" + this.pattern + "/" + this.flags;
    }

    public set pattern(pattern: string) {
        this.editor.replaceRange(pattern, {line: 0, ch: this.prefix.length}, {line: 0, ch: this.prefix.length + this.pattern.length});
    }

    public get pattern() {
        const text = this.editor.getValue();
        return text.slice(this.prefix.length, text.length - this.suffix.length);
    }

    public set flags(flags: string) {
        this.display(this.pattern, app.flavor.validateOptions(flags));
    }

    public get flags() {
        return this.options;
    }

    private display(pattern: string, flags: string) {
        const [prefix, suffix] = notation(app.flavor.value, flags);
        const value = prefix + pattern + suffix;
        this.showAllMatches.ariaPressed = String(flags.includes("g"));
        this.flagsList.selected = flags.split("");
        if (value === this.editor.getValue() && prefix === this.prefix && suffix === this.suffix) {
            if (this.options !== flags) {
                this.options = flags;
                this._deferUpdate();
            }
            return;
        }
        const cursor = Math.max(0, this.editor.getCursor().ch - this.prefix.length);
        this.prefix = prefix;
        this.suffix = suffix;
        this.options = flags;
        this.decorating = true;
        this.editor.operation(() => {
            this.decorators.forEach((mark) => mark.clear());
            this.editor.setValue(value);
            const mark = (start: number, end: number, left: boolean) => this.editor.markText({line: 0, ch: start}, {line: 0, ch: end}, {
                className: "exp-decorator", readOnly: true, atomic: true, inclusiveLeft: left, inclusiveRight: !left
            });
            this.decorators = [];
            if (prefix) {
                this.decorators.push(mark(0, prefix.length, true));
            }
            if (suffix) {
                this.decorators.push(mark(prefix.length + pattern.length, value.length, false));
            }
            this.editor.setCursor(0, prefix.length + Math.min(cursor, pattern.length));
        });
        this.decorating = false;
        this._deferUpdate();
    }

    public get token() {
        return this.lexer.token;
    }

    public showError(error?: RegexError) {
        this.nativeMark?.clear();
        this.nativeError = error?.id === "regexparse" ? error : undefined;
        const offset = this.nativeError?.offset;
        if (offset !== undefined && this.pattern.length) {
            const ch = this.prefix.length + Math.min(Math.max(offset, 0), this.pattern.length - 1);
            this.nativeMark = this.editor.markText({line: 0, ch}, {line: 0, ch: ch + 1}, {className: "exp-error"});
        }
        $.toggleClass(this.editorEl, "error", !!this.nativeError || !!this.lexer.errors.length);
    }

    public showFlags() {
        app.tooltip.toggle.toggleOn("flags", this.flagsEl, this.flagsBtn, true, -2);
    }

    public toggleFlag(s: string) {
        const flags = this.flags, i = flags.indexOf(s);
        this.flags = i >= 0 ? flags.replace(s, "") : flags + s;
    }

    public insert(str: string) {
        this.editor.replaceSelection(str, "end");
    }

    public selectAll() {
        this.editor.focus();
        this.editor.setSelection({line: 0, ch: this.prefix.length}, {line: 0, ch: this.prefix.length + this.pattern.length});
    }

    // private methods:
    public _initUI(el: HTMLElement) {
        this.editorEl = $.query("> .editor", el);
        const editor = this.editor = CMUtils.create(this.editorEl, {
            mode: regexMode,
            extraKeys: {"Ctrl-A": () => this.selectAll(), "Cmd-A": () => this.selectAll()},
            singleLine: true
        }, "100%", "100%");

        editor.on("beforeChange", (cm, change) => {
            if (!this.decorating) {
                CMUtils.enforceMaxLength(cm, change, 2500 + this.prefix.length + this.suffix.length);
            }
        });
        editor.on("mousedown", (cm, evt) => this._onEditorMouseDown(cm, evt));
        editor.on("change", (cm, evt) => this._onEditorChange(cm, evt));
        editor.on("keydown", (cm, evt) => this._onEditorKeyDown(cm, evt));
        // hacky method to disable overwrite mode on expressions to avoid overwriting flags:
        editor.toggleOverwrite = () => {};

        this.errorEl = $.query(".icon.alert", this.editorEl);
        this.errorEl.addEventListener("mouseenter", (evt) => this._onMouseError(evt));
        this.errorEl.addEventListener("mouseleave", (evt) => this._onMouseError(evt));

        this.highlighter = new ExpressionHighlighter(editor);
        this.hover = new ExpressionHover(editor, this.highlighter);

        initEnginePicker($.query(".engine", el));
        this._initTooltips(el);
        this.value = this.defaultPattern;
    }

    public _deferUpdate() {
        Utils.defer(() => this._update(), "Expression._update");
    }

    public _update() {
        const expr = this.editor.getValue();
        this.lexer.profile = app.flavor.profile;
        const token = this.lexer.parse(expr, this.prefix.length, expr.length - this.suffix.length, this.flags);
        $.toggleClass(this.editorEl, "error", !!this.lexer.errors.length);
        this.hover.token = token;
        this.highlighter.draw(token);
        this.dispatchEvent("change");
    }

    public _initTooltips(el: HTMLElement) {
        const template = $.template`<svg class="inline check icon"><use xlink:href="#check"></use></svg> ${"label"}`;
        this.flagsBtn = $.query("section.expression .button.flags", el);
        this.flagsEl = $.query("#library #tooltip-flags");
        this.showAllMatches = $.query<HTMLButtonElement>(".show-all-matches", this.flagsEl);
        this.showAllMatches.addEventListener("click", () => this.toggleFlag("g"));
        this.flagsList = new List($.query("ul.list", this.flagsEl), {data: [], multi: true, template});
        this.flagsList.on("change", () => this._onFlagListChange());
        this.flagsBtn.addEventListener("click", (evt) => this.showFlags());
        $.query("button.help", this.flagsEl).addEventListener("click", () => app.sidebar.goto("flags"));
    }

    // event handlers:
    public _onFlagListChange() {
        const scope = !app.flavor.isFlagSupported("g") && this.flags.includes("g") ? "g" : "";
        this.flags = scope + this.flagsList.selectedIds.join("");
    }

    public _onFlavorChange() {
        const flavor = app.flavor, profile = flavor.profile;

        const supported = Expression.FLAGS.split("").filter((n) => !!profile.flags[n]);
        $.query(".match-scope", this.flagsEl).hidden = flavor.isFlagSupported("g");
        const labels = Expression.FLAG_LABELS;
        this.flagsList.data = supported.map((n) => ({id: n, label: flavor.value === "ruby" && n === "m" ? "<em>m</em> · " + lang.refDotallLabel : labels[n]}));
        const pattern = this.pattern, wasDefault = pattern === this.defaultPattern;
        this.defaultPattern = defaultPattern(flavor.value);
        this.display(wasDefault ? this.defaultPattern : pattern, flavor.validateOptions(this.flags));
        this._deferUpdate();
    }

    public _onEditorMouseDown(cm: CodeMirror.Editor, evt: MouseEvent) {
        // offset by half a character to make accidental clicks less likely:
        const index = CMUtils.getCharIndexAt(cm, evt.clientX - cm.defaultCharWidth() * 0.6, evt.clientY);
        if (this.suffix && index != null && index >= this.prefix.length + this.pattern.length) {
            this.showFlags();
        }
    }

    public _onEditorChange(cm: CodeMirror.Editor, evt: CodeMirror.EditorChange) {
        if (this.decorating) {
            return;
        }
        this._deferUpdate();
        const str = evt.text[0];
        if (app.flavor.value !== "js" || evt.origin !== "paste" || str.length < 3 || !str.match(/^\/.+[^\\]\/[a-z]*$/ig) || evt.from.ch !== 1 || evt.to.ch != 1 + evt.removed![0].length) {
            // not pasting a full expression.
            return;
        }
        this.value = str;
    }

    public _onEditorKeyDown(cm: CodeMirror.Editor, evt: KeyboardEvent) {
        // Ctrl or Command + D by default, will delete the expression and the flags field, Re: https://github.com/gskinner/regexr/issues/74
        // So we just manually reset to nothing here.
        if ((evt.ctrlKey || evt.metaKey) && evt.keyCode == 68) {
            evt.preventDefault();
            this.pattern = "";
        }
    }

    public _onMouseError(evt: MouseEvent) {
        const tt = app.tooltip.hover, errs = this.lexer.errors;
        if (evt.type === "mouseleave") {
            return tt.hide("error");
        }
        if (this.nativeError?.message) {
            return tt.showOn("error", "<span class='error'>" + lang.parseError + ":</span> " + Utils.htmlSafe(this.nativeError.message), this.errorEl);
        }
        if (errs.length === 0) {
            return;
        }
        const err = errs.length === 1 && errs[0].error;
        const str = err ? app.reference.getError(err, errs[0]) : lang.parseProblems;
        const label = err && err.warning ? lang.warning : lang.parseError;
        tt.showOn("error", "<span class='error'>" + label + ":</span> " + str, this.errorEl);
    }

    public static FLAGS = "gimsuxyU"; // for flag order
    public static FLAG_LABELS: Record<string, string> = {
        "g": lang.flagG,
        "i": lang.flagI,
        "m": lang.flagM,
        "s": lang.flagS,
        "u": lang.flagU,
        "x": lang.flagX,
        "y": lang.flagY,
        "U": lang.flagUngreedy
    };
}
