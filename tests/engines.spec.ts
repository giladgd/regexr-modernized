import {readdirSync} from "node:fs";
import {expect, type Page, test} from "@playwright/test";
import {defaultBuffers, engines, type EngineId} from "../src/engines/catalog";
import type {SolveRequest, SolveResult} from "../src/types";

const fixtures: Record<EngineId, [string, string, string, string, number]> = {
    js: ["(?<=#)([a-z]+)", "🙂#cat", "$1!", "🙂#cat!", 3],
    pcre2: ["#\\K(?P<word>[a-z]++)", "🙂#cat", "${1}!", "🙂#cat!", 3],
    python: ["(?P<word>\\w+)(?P=word)", "🙂éé", "\\g<word>!", "🙂é!", 2],
    re2: ["(?P<word>[[:alpha:]]+)", "🙂cat", "${word}!", "🙂cat!", 2],
    rust: ["(?P<miss>z)?(\\p{Letter}+)", "🙂é", "${2}!", "🙂é!", 2],
    cpp: ["(cat)\\1", "🙂catcat", "$1!", "🙂cat!", 2],
    bre: ["\\(a\\{2\\}\\)\\1", "🙂aaaa", "$1!", "🙂aa!", 2],
    ere: ["(a|aa)", "🙂aa", "$1!", "🙂aa!", 2],
    lua: ["(%b())", "🙂(a(b))", "%1!", "🙂(a(b))!", 2],
    java: ["(\\p{Lu}++)", "🙂CAT", "$1!", "🙂CAT!", 2],
    dotnet: ["(?<word>[a-z]+)", "🙂cat", "${word}!", "🙂cat!", 2],
    perl: ["#\\K(?<word>[a-z]+)", "🙂#cat", "$1!", "🙂#cat!", 3],
    ruby: ["(?<word>[[:alpha:]]+)", "🙂café", "\\k<word>!", "🙂café!", 2],
    swift: ["(.)", "e\u0301", "$1!", "e\u0301!", 0],
    icu: ["(\\X)", "e\u0301", "$1!", "e\u0301!", 0]
};

async function chooseEngine(page: Page, id: EngineId) {
    await page.locator("button.engine").click();
    await page.locator(`[role="option"][data-id="${id}"]`).click();
}

const workerUrl = "/assets/" + readdirSync("dist/assets").find((name) => /^RegExWorker-.+\.js$/.test(name));

for (const [key, [pattern, text, input, output, index]] of Object.entries(fixtures)) {
    const engine = key as EngineId;
    test(engine + " executes locally and keeps capture positions", async ({page, context, baseURL}) => {
        const external: string[] = [];
        await context.route("**/*", (route) => {
            if (new URL(route.request().url()).origin !== baseURL) {
                external.push(route.request().url());
                return route.abort();
            }
            return route.continue();
        });
        await page.goto("/");
        await page.evaluate(({engine, workerUrl}) => new Promise<void>((resolve, reject) => {
            const w = new Worker(workerUrl, {type: "module"});
            Object.assign(window, {verifyWorker: w});
            w.onerror = (evt) => reject(new Error(evt.message));
            w.onmessage = ({data}) => (data === "ready" ? resolve() : reject(new Error(JSON.stringify(data))));
            w.postMessage(engine);
        }), {engine, workerUrl});
        await context.setOffline(true);
        const run = (request: SolveRequest) => page.evaluate((request) => new Promise<SolveResult>((resolve) => {
            const w = (window as typeof window & {verifyWorker: Worker}).verifyWorker;
            w.onmessage = (evt: MessageEvent<SolveResult>) => resolve(evt.data);
            w.postMessage(request);
        }), request);
        const result = await run({mode: "text", engine, pattern, flags: "g", text, tool: {id: "replace", input}});
        expect(result.error).toBeUndefined();
        expect(result.matches[0]?.i).toBe(index);
        expect(result.tool?.result).toBe(output);
        expect(result.matches[0]?.groups?.length).toBeGreaterThan(0);
        const tests = await run({mode: "tests", engine, pattern, flags: "g", tests: [
            {id: "1", type: "any", text, name: ""}, {id: "2", type: "none", text: "", name: ""}
        ]});
        expect(tests.matches.map((m) => m.i)).toEqual([index, -1]);
        const invalid = await run({mode: "text", engine, pattern: "[", flags: "g", text: "a", tool: {id: "list", input: ""}});
        expect(invalid.error).toBeDefined();
        const list = await run({engine, mode: "text", flags: "", pattern: "a", text: "aba",
            tool: {id: "list", input: defaultBuffers(engine).list}});
        expect(list.error).toBeUndefined();
        expect(list.tool?.result).toBe("a\na\n");
        expect(list.matches).toHaveLength(1);
        const empty = await run({engine, mode: "text", flags: "g", pattern: "a*", text: "b", tool: {id: "explain", input: null}});
        expect(empty.matches.map((match) => match.i)).toEqual([0, 1]);
        if (engine === "python") {
            const nonempty = await run({engine, mode: "text", flags: "g", pattern: "a*?", text: "aa", tool: {id: "explain", input: null}});
            expect(nonempty.matches.map(({i, l}) => [i, l])).toEqual([[0, 0], [0, 1], [1, 0], [1, 1], [2, 0]]);
            const unicode = await run({engine, mode: "text", flags: "g", pattern: "\\N{EM DASH}", text: "—", tool: {id: "explain", input: null}});
            expect(unicode.matches[0]?.l).toBe(1);
        }
        expect(external).toEqual([]);
        await context.setOffline(false);
        const link = new URLSearchParams({engine, expression: "/" + pattern + "/g", text, replace: input, focus: "replace"});
        await page.goto("/?" + link);
        await expect(page.locator(".tools .result textarea")).toHaveValue(output, {timeout: 20000});
        await page.locator("button.flags").click();
        const menu = page.locator("#tooltip-flags");
        const scope = menu.getByRole("button", {name: "Show all matches"});
        const global = menu.locator('[data-id="g"]');
        if (engine === "js" || engine === "perl") {
            await expect(scope).toBeHidden();
            await expect(global).toHaveClass(/selected/);
            await expect(page.locator(".expression .CodeMirror-line").first()).toHaveText(engine === "js" ? "/" + pattern + "/g" : "m{" + pattern + "}g");
        } else {
            await expect(global).toHaveCount(0);
            await expect(scope).toHaveAttribute("aria-pressed", "true");
            await expect(scope).toBeVisible();
            await expect(menu.getByRole("separator")).toHaveCount(engine === "lua" ? 1 : 2);
        }
    });
}

test("Show all matches changes C++ results independently of the compiled expression", async ({page}) => {
    await page.goto("/?engine=cpp&expression=/a/i&text=aAa&replace=X&focus=replace");
    const expression = page.locator(".expression .CodeMirror-line").first();
    const output = page.locator(".tools .result textarea");
    const count = page.locator("section.text header .result");
    const flags = page.locator("button.flags");
    const scope = page.getByRole("button", {name: "Show all matches"});
    const compiled = 'std::regex(R"(a)", std::regex::icase)';
    await expect(expression).toHaveText(compiled);
    await expect(output).toHaveValue("XAa");
    await flags.click();
    await expect(scope).toHaveAttribute("aria-pressed", "false");
    await scope.press("Space");
    await expect(scope).toHaveAttribute("aria-pressed", "true");
    await expect(expression).toHaveText(compiled);
    await expect(count).toContainText("3 matches");
    await expect(output).toHaveValue("XXX");
    await page.locator('#tooltip-flags [data-id="i"]').click();
    await expect(count).toContainText("2 matches");
    await expect(output).toHaveValue("XAX");
    await flags.click();
    await flags.click();
    await expect(scope).toHaveAttribute("aria-pressed", "true");
    await scope.click();
    await expect(count).toContainText("1 match");
    await expect(output).toHaveValue("XAa");
    await flags.click();
    await chooseEngine(page, "perl");
    await expect(expression).toHaveText("m{a}");
    await flags.click();
    await page.locator('#tooltip-flags [data-id="g"]').click();
    await expect(expression).toHaveText("m{a}g");
    await expect(count).toContainText("2 matches");
});

test("restores a shared engine and its tool input", async ({page}) => {
    await page.goto("/?engine=pcre&expression=%2Ffoo%5CKbar%2Fg&replace=%241&focus=replace");
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator(".engine-label")).toHaveText(engines.pcre2[0]);
    await chooseEngine(page, "python");
    await expect(page.locator(".expression .CodeMirror-line").first()).toContainText('re.compile(r"');
    await expect.poll(() => page.evaluate(() => new Promise<string>((resolve, reject) => {
        const request = indexedDB.open("regexr");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
            const db = request.result, transaction = db.transaction("patterns");
            const entry: IDBRequest<{engine: EngineId}> = transaction.objectStore("patterns").get(history.state.id);
            transaction.onabort = () => reject(transaction.error);
            transaction.oncomplete = () => {
                db.close();
                resolve(entry.result.engine);
            };
        };
    }))).toBe("python");
    await page.reload();
    await expect(page.locator(".engine-label")).toHaveText(engines.python[0]);
});

test("changes the open Cheatsheet and Reference with the engine", async ({page}) => {
    await page.setViewportSize({width: 1120, height: 800});
    await page.goto("/");
    await page.locator('.sidebar [data-id="cheatsheet"]').click();
    const sheet = page.locator(".sidebar #cheatsheet");
    await expect(sheet.getByText("(?=abc)", {exact: true})).toBeVisible();
    await chooseEngine(page, "re2");
    await expect(sheet.getByText("(?=abc)", {exact: true})).toBeHidden();
    await chooseEngine(page, "bre");
    await sheet.getByText("\\(abc\\)", {exact: true}).click();
    await expect(page.locator(".expression .CodeMirror-line").first()).toContainText("\\(abc\\)");
    await page.locator(".sidebar .back").click();
    await page.locator('.sidebar [data-id="reference"]').click();
    const search = page.locator('.sidebar input[type="search"]');
    await chooseEngine(page, "pcre2");
    await search.fill("lookahead");
    await expect(page.locator('.sidebar [data-id="poslookahead"]')).toBeVisible();
    await chooseEngine(page, "rust");
    await expect(search).toHaveValue("lookahead");
    await expect(page.locator('.sidebar [data-id="poslookahead"]')).toBeHidden();
    await search.fill("global search");
    const global = page.locator('.sidebar [data-id="global"]');
    await expect(global).toBeHidden();
    await chooseEngine(page, "perl");
    await expect(global).toBeVisible();
});

test("keeps new entries and browser history independent of the URL", async ({page}) => {
    await page.goto("/?expression=%2Fa%2Fg&engine=python&text=a");
    await expect(page).toHaveURL(/\/$/);
    await page.locator(".header .new").click();
    await expect(page.locator(".engine-label")).toHaveText(engines.js[0]);
    await chooseEngine(page, "re2");
    await page.goBack();
    await expect(page.locator(".engine-label")).toHaveText(engines.python[0]);
    await expect(page).toHaveURL(/\/$/);
    await page.goForward();
    await expect(page.locator(".engine-label")).toHaveText(engines.re2[0]);
    await expect(page).toHaveURL(/\/$/);
});

test("loads only the chosen runtime and preserves the raw pattern across notations", async ({page, context}) => {
    const runtimes: string[] = [];
    context.on("request", (request) => {
        const url = new URL(request.url()).pathname;
        if (/\/assets\/engines\/build\//.test(url)) {
            runtimes.push(url);
        }
    });
    await page.goto("/");
    await expect(page.locator("section.text header .result")).toContainText("match");
    expect(runtimes).toHaveLength(0);
    const cm = page.locator("section.expression .CodeMirror");
    await cm.click();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.insertText('a/b"c\\d');
    for (const engine of ["python", "bre", "pcre2", "js"] as const) {
        await chooseEngine(page, engine);
        await expect(cm.locator(".CodeMirror-line").first()).toContainText('a/b"c\\d');
    }
    await cm.click();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.insertText("abc");
    await expect(cm.locator(".CodeMirror-line").first()).toHaveText("/abc/g");
    expect(runtimes.every((url) => /\/build\/(?:python|pcre2|libc)\//.test(url))).toBe(true);
});

test("switches the default pattern between engine syntaxes", async ({page}) => {
    const line = page.locator(".expression .CodeMirror-line").first();
    const result = page.locator(".tools .result textarea");
    await page.goto("/?engine=bre&text=A_2+B+Cat&focus=list");
    await expect(line).toHaveText("\\([A-Z]\\)[[:alnum:]_]\\{1,\\}");
    await expect(result).toHaveValue("A_2\nCat\n");
    for (const [engine, expression] of [
        ["ere", "([A-Z])[[:alnum:]_]+  REG_EXTENDED"],
        ["lua", 'string.find(text, "([A-Z])[%w_]+")'],
        ["js", "/([A-Z])\\w+/g"]
    ] as const) {
        await chooseEngine(page, engine);
        await expect(line).toHaveText(expression);
        await expect(result).toHaveValue("A_2\nCat\n");
    }

    await page.locator("section.expression .CodeMirror").click();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.insertText("([A-Z])x+");
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.insertText("([A-Z])\\w+");
    await page.locator("button.flags").click();
    await page.locator('#tooltip-flags [data-id="g"]').click();
    await page.locator("button.flags").click();
    await chooseEngine(page, "lua");
    await expect(line).toHaveText('string.find(text, "([A-Z])[%w_]+")');
    await chooseEngine(page, "js");
    await expect(line).toHaveText("/([A-Z])\\w+/");
});

test("an execution timeout leaves the editor usable", async ({page}) => {
    await page.route("**/RegExWorker-*.js", (route) => route.fulfill({contentType: "text/javascript", body: `
        onmessage = ({data}) => {
            if (typeof data === "string") {
                setTimeout(() => postMessage("ready"), 400);
            } else if (data.pattern !== "hold") {
                postMessage({mode: data.mode, matches: [{i: 0, l: 1}], time: 1});
            }
        };
    `}));
    await page.goto("/?expression=/hold/g&text=a");
    const result = page.locator("section.text header .result");
    await expect(result).toHaveClass(/error/);
    await page.locator("section.expression .CodeMirror").click();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.insertText("a");
    await expect(result).toContainText("1 match");
    await expect(result).not.toHaveClass(/error/);
});

test("restores the active entry's engine after another tab edits it", async ({page, context}) => {
    await page.goto("/?expression=/a/g&text=aaa&focus=replace&replace=custom");
    await expect(page).toHaveURL(/\/$/);
    const id = await page.evaluate(() => history.state.id as string);
    const other = await context.newPage();
    await other.addInitScript((id) => history.replaceState({id}, ""), id);
    await other.goto("/");
    await expect(other.locator(".tools .result textarea")).toHaveValue("customcustomcustom");
    await chooseEngine(other, "python");
    await expect(other.locator(".expression .CodeMirror-line").first()).toContainText("re.compile");
    await expect.poll(async () => {
        await page.evaluate(() => window.dispatchEvent(new Event("focus")));
        return page.locator(".engine-label").textContent();
    }).toBe(engines.python[0]);
    await expect(page.locator(".tools .result textarea")).toHaveValue("customcustomcustom");
    await expect(page).toHaveURL(/\/$/);
});

test("the Engine dropdown shows each language logo and supports keyboard selection", async ({page}) => {
    const sprites: string[] = [];
    page.on("request", (request) => {
        if (/\/languages-[^/]+\.svg$/.test(new URL(request.url()).pathname)) {
            sprites.push(request.url());
        }
    });
    await page.setViewportSize({width: 360, height: 480});
    await page.goto("/");
    const trigger = page.getByRole("button", {name: "Engine · ECMAScript"});
    await expect(trigger).toBeVisible();
    expect(sprites).toHaveLength(0);
    await trigger.press("ArrowDown");
    const list = page.getByRole("listbox", {name: "Engine"});
    const options = list.getByRole("option");
    await expect(options).toHaveCount(Object.keys(engines).length);
    await expect(list.getByRole("option", {selected: true})).toBeFocused();
    const logos = page.locator("#engine-options .engine-languages svg use");
    await expect(logos).toHaveCount(Object.values(engines).reduce((total, [, languages]) => total + languages.length, 0));
    await expect.poll(() => logos.evaluateAll((items) => items.every((item) =>
        item instanceof SVGUseElement && new URL(item.href.baseVal, location.href).origin === location.origin && item.getBBox().width > 0
    ))).toBe(true);
    expect(sprites.length).toBeGreaterThan(0);
    await page.keyboard.press("End");
    await expect(options.last()).toBeFocused();
    await expect(options.last()).toBeInViewport({ratio: 1});
    await page.keyboard.press("Enter");
    const lua = page.getByRole("button", {name: "Engine · Lua patterns"});
    await expect(lua).toBeFocused();
    await expect(list).toBeHidden();
    await lua.click();
    await expect(options.last()).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("Home");
    await page.keyboard.press("Escape");
    await expect(lua).toBeFocused();
    await lua.click();
    await page.keyboard.press("Tab");
    const flags = page.getByRole("button", {name: "Flags", exact: true});
    await expect(flags).toBeFocused();
    await expect(list).toBeHidden();
    await lua.click();
    await flags.click();
    await expect(page.locator("#tooltip-flags")).toBeVisible();
    await expect(lua).toHaveAttribute("aria-expanded", "false");
});

test("the Engine menu scrolls edge to edge and its chevron pages through the options", async ({page}) => {
    await page.emulateMedia({reducedMotion: "reduce"});
    await page.setViewportSize({width: 360, height: 480});
    await page.goto("/");
    await page.getByRole("button", {name: "Engine · ECMAScript"}).click();
    const panel = page.locator("#tooltip-engines");
    const scroll = panel.locator(".dropdown-scroll");
    const more = panel.getByRole("button", {name: "Show more engines"});
    await expect(more).toBeVisible();
    const edges = await scroll.evaluate((element) => {
        const area = element.getBoundingClientRect();
        const surface = element.closest(".tooltip > .content")!.getBoundingClientRect();
        const divider = element.previousElementSibling!.getBoundingClientRect();
        return [area.left - surface.left, area.right - surface.right, area.bottom - surface.bottom, area.top - divider.bottom];
    });
    expect(edges.every((difference) => Math.abs(difference) < 1)).toBe(true);
    const rows = panel.getByRole("option");
    const first = await rows.first().boundingBox(), fifth = await rows.nth(4).boundingBox();
    await more.click();
    await expect.poll(async () => Math.abs(await scroll.evaluate((element) => element.scrollTop) - (fifth!.y - first!.y))).toBeLessThan(1);
    await more.focus();
    await scroll.evaluate((element) => element.scrollTo(0, element.scrollHeight));
    await expect(more).toBeHidden();
    await expect(rows.last()).toBeFocused();
    await scroll.evaluate((element) => element.scrollTo(0, 0));
    await expect(more).toBeVisible();
});
