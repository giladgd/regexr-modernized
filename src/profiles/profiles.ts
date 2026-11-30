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

import {engines, type EngineId} from "../engines/catalog";
import {core} from "./core";

import {javascript as js} from "./javascript";

function inherit<T>(base: Record<string, T>, overrides: Record<string, boolean | undefined>) {
    const result = {...base};
    for (const key in overrides) {
        if (overrides[key] === false) {
            delete result[key];
        }
    }
    return result;
}

const profile = {
    ...core, id: js.id, label: js.label, browser: true,
    flags: inherit(core.flags, js.flags),
    escCharCodes: inherit(core.escCharCodes, js.escCharCodes),
    escCharTypes: inherit(core.escCharTypes, js.escCharTypes),
    charTypes: inherit(core.charTypes, {}),
    unquantifiable: inherit(core.unquantifiable, {}),
    badEscChars: {} as Record<string, boolean>,
    unicodeScripts: inherit(js.unicodeScripts === false ? {} : core.unicodeScripts, {}),
    unicodeCategories: inherit(js.unicodeCategories === false ? {} : core.unicodeCategories, {}),
    posixCharClasses: {} as Record<string, boolean>,
    modes: {} as Record<string, string>,
    tokens: inherit(core.tokens, js.tokens),
    substTokens: inherit(core.substTokens, js.substTokens),
    config: {...core.config, ...js.config},
    docs: {...js.docs, notunicodecat: js.docs.unicodecat, unicodescript: js.docs.unicodecat,
        notunicodescript: js.docs.unicodecat} as Record<string, {tip?: string, desc?: string, ext?: string}>
};

export type Profile = typeof profile;
const noLook = "poslookahead neglookahead poslookbehind neglookbehind";
const basic = "open close char set setnot setclose range group groupclose escchar quant";
const modern = basic + " noncapgroup namedgroup lazy";
const definitions: Record<Exclude<EngineId, "js">, [string, string, string]> = {
    pcre2: ["imsuxU", "", "AGbBdDhHKNpPRsSvVwWXZz"],
    re2: ["imsU", modern + " posixcharclass unicodecat notunicodecat unicodescript notunicodescript escsequence", "AbBdDsSwWz"],
    rust: ["imsxU", modern + " posixcharclass unicodecat notunicodecat unicodescript notunicodescript", "AbBdDsSwWz"],
    python: ["imsx", modern + " " + noLook + " atomic possessive numref namedref comment conditional conditionalgroup", "AbBdDsSwWZz"],
    java: ["imsx", modern + " " + noLook + " atomic possessive numref namedref posixcharclass unicodecat", "AbBdDsSwWzZ"],
    dotnet: ["imsx", modern + " " + noLook + " atomic numref namedref conditional unicodecat", "AbBdDsSwWzZG"],
    ruby: ["imx", modern + " " + noLook + " atomic possessive numref namedref posixcharclass", "AbBdDsSwWzZGKhH"],
    perl: ["gimsx", "", "AGbBdDhHKNpPRsSvVwWXZz"],
    swift: ["ims", modern + " poslookahead neglookahead atomic possessive numref namedref", "AbBdDsSwWXzZ"],
    icu: ["imsx", modern + " " + noLook + " atomic possessive numref namedref unicodecat unicodescript", "AbBdDsSwWXzZGR"],
    cpp: ["i", basic + " noncapgroup lazy numref poslookahead neglookahead", "bBdDsSwW"],
    ere: ["im", basic + " posixcharclass", ""],
    bre: ["im", basic + " posixcharclass numref", ""],
    lua: ["", basic.replace(" quant", "") + " numref lazy", ""]
};

function keep<T>(entries: Record<string, T>, keys: string[]) {
    return Object.fromEntries(Object.entries(entries).filter(([key]) => keys.includes(key)));
}

function makeProfile(id: Exclude<EngineId, "js">): Profile {
    const [flags, tokens, escapes] = definitions[id];
    const pcre = id === "pcre2" || id === "perl";
    return {
        ...profile, id, label: engines[id][0],
        flags: {...keep(core.flags, [...flags]), ...(id === "ruby" ? {m: "dotall"} : {})},
        tokens: pcre ? inherit(core.tokens, {escunicodeu: false, escunicodeub: false}) : {...keep(core.tokens, tokens.split(" ")), ...(id === "lua" ? {luaBalanced: true, luaFrontier: true} : {})},
        escCharCodes: pcre ? inherit(core.escCharCodes, {v: false}) : keep(core.escCharCodes, [...("bre ere lua".split(" ").includes(id) ? "" : "atnfrv0")]),
        escCharTypes: id === "lua" ? keep(core.escCharTypes, [..."wWdDsS"]) : keep(core.escCharTypes, [...escapes]),
        charTypes: id === "bre" ? keep(core.charTypes, [".", "^", "$", "*"]) : id === "lua" ? keep(core.charTypes, [".", "^", "$", "*", "+", "?"]) : profile.charTypes,
        modes: pcre ? core.modes : keep(core.modes, [...flags]),
        unicodeCategories: core.unicodeCategories, unicodeScripts: core.unicodeScripts,
        posixCharClasses: core.posixCharClasses,
        badEscChars: pcre ? {u: true, U: true, l: true, L: true} : {},
        config: {...core.config, looseesc: false, reftooctalalways: false, substdecomposeref: false},
        substTokens: pcre ? inherit(core.substTokens, {"subst_$esc": false, "subst_$&match": false, "subst_$before": false, "subst_$after": false}) : id === "cpp" ? profile.substTokens : {
            "subst_group": true, "subst_0match": true, "subst_esc": true, ...(id === "ruby" || id === "python" ? {"subst_bsgroup": true} : {"subst_$group": true})
        },
        docs: {flags: {ext: ""}}
    };
}

export const profiles: Record<EngineId, Profile> = {
    js: profile, pcre2: makeProfile("pcre2"), re2: makeProfile("re2"), rust: makeProfile("rust"), python: makeProfile("python"),
    java: makeProfile("java"), dotnet: makeProfile("dotnet"), ruby: makeProfile("ruby"), perl: makeProfile("perl"),
    swift: makeProfile("swift"), icu: makeProfile("icu"), ere: makeProfile("ere"), bre: makeProfile("bre"), cpp: makeProfile("cpp"), lua: makeProfile("lua")
};
