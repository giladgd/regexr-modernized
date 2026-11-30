import assert from "node:assert/strict";
import {mkdir, mkdtemp, rm, writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {test} from "node:test";
import {createLogger, resolveConfig} from "vite";
import {output} from "../engines/runtimes.ts";
import {engineBuilds} from "../engines/vite.ts";

test("Vite exposes complete runtimes and requires all of them in CI builds", async (t) => {
    const cwd = process.cwd();
    const ci = process.env.CI;
    const root = await mkdtemp(join(tmpdir(), "regexr-engine-builds-"));
    t.after(async () => {
        process.chdir(cwd);
        if (ci === undefined) {
            delete process.env.CI;
        } else {
            process.env.CI = ci;
        }
        await rm(root, {recursive: true, force: true});
    });
    process.chdir(root);
    delete process.env.CI;
    const logger = createLogger("silent");
    const warn = t.mock.method(logger, "warn");
    const config = (command: "serve" | "build") => resolveConfig({configFile: false, plugins: [engineBuilds()], customLogger: logger}, command);
    const visible = async (command: "serve" | "build") => JSON.parse((await config(command)).define!.__AVAILABLE_ENGINES__);
    assert.deepEqual(await visible("build"), ["js"]);
    assert.match(warn.mock.calls[0].arguments[0], /Missing engine builds: .*Python/);

    const python = join(output, "python");
    await mkdir(python, {recursive: true});
    await writeFile(join(python, "files.json"), JSON.stringify({"brython.min.js": 2, "unicode.txt": 2}));
    await writeFile(join(python, "brython.min.js"), "js");
    assert.deepEqual(await visible("serve"), ["js"]);
    await writeFile(join(python, "unicode.txt"), "ok");
    assert.deepEqual(await visible("build"), ["js", "python"]);
    await writeFile(join(python, "unicode.txt"), "x");
    assert.deepEqual(await visible("build"), ["js"]);

    process.env.CI = "true";
    assert.deepEqual(await visible("serve"), ["js"]);
    await assert.rejects(config("build"), /Missing engine builds: .*Python/);
});
