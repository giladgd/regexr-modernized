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

import {lang} from "../lang/language";
import {DOMUtils as $} from "../utils/DOMUtils";
import {Utils} from "../utils/Utils";
import {BrowserSolver} from "../helpers/BrowserSolver";
import {highlightRegex} from "../regexMode";

import {app} from "../app";

export class Example {
    public static solver = new BrowserSolver();
    public el: HTMLElement;
    public title: string;
    public _example?: string[];

    public constructor(title: string, ex: string[]) {
        this.el = $.create("div", "example");
        this.title = title;
        this.example = ex;
    }

    public set example(ex: string[]) {
        if (ex === this._example) {
            return;
        }
        this._example = ex;

        const [exp, txt] = ex;
        let str = this.title ? "<h1>" + this.title + "</h1><hr>" : "";
        const load = "<button class='icon-button load'><svg class='icon' aria-hidden='true'><use href='#arrow-insert'></use></svg></button>";
        str += "<code class='expression'>" + load + "<span></span></code>";
        if (txt) {
            str += "<hr><code class='text'>" + load + "<span></span></code>";
        }
        this.el.innerHTML = str;
        this.el.querySelector("code.expression .load")?.setAttribute("aria-label", lang.loadExpression);
        this.el.querySelector("code.text .load")?.setAttribute("aria-label", lang.loadText);
        if (exp) {
            highlightRegex($.query("code.expression > span", this.el), exp, app.flavor.value);
            $.query("code.expression > .load", this.el).addEventListener("click", () => {
                app.expression.value = exp;
            });
        }
        if (txt) {
            const preview = $.query("code.text > span", this.el), text = txt.slice(0, 160);
            preview.textContent = text;
            const {source, flags} = Utils.decomposeRegEx(exp);
            Example.solver.solve({engine: app.flavor.value, pattern: source, flags: app.flavor.validateOptions(flags),
                mode: "text", text, tool: {id: "explain", input: null}}, ({matches}) => {
                preview.replaceChildren();
                let offset = 0;
                for (const {i, l} of matches) {
                    preview.append(text.slice(offset, i));
                    const em = document.createElement("em");
                    em.textContent = text.slice(i, i + l);
                    preview.append(em);
                    offset = i + l;
                }
                preview.append(text.slice(offset) + (txt.length > text.length ? "…" : ""));
            });
            $.query("code.text > .load", this.el).addEventListener("click", () => app.text.value = txt);
        }
    }
}
