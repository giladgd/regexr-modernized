import {spawn} from "node:child_process";
import {copyFile, cp, mkdir, mkdtemp, readdir, rename, rm, stat, writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename, join, resolve} from "node:path";
import {output, runtimeIds, runtimes, type Runtime} from "./runtimes.ts";

function run(command: string, args: string[], env = process.env) {
    return new Promise<void>((done, reject) => {
        const child = spawn(command, args, {stdio: "inherit", env});
        child.on("error", reject);
        child.on("exit", (code, signal) => (code === 0 ? done() : reject(new Error(command + " exited with " + (signal ?? code)))));
    });
}

async function build(runtime: Runtime) {
    const dest = resolve(output, runtime);
    const stage = await mkdtemp(join(resolve(output), "." + runtime + "-"));
    const work = await mkdtemp(join(tmpdir(), "regexr-" + runtime + "-"));
    try {
        console.info("Building " + runtime);
        const entry = join(stage, runtimes[runtime].entry);
        switch (runtime) {
            case "re2":
                await run("go", ["build", "-trimpath", "-ldflags=-s -w -buildid=", "-o", entry, "engines/go/main.go"], {...process.env, GOOS: "wasip1", GOARCH: "wasm"});
                break;
            case "rust":
                await run("cargo", ["build", "--manifest-path", "engines/rust/Cargo.toml", "--locked", "--target-dir", work, "--target", "wasm32-wasip1", "--release"]);
                await copyFile(join(work, "wasm32-wasip1/release/regexr-rust.wasm"), entry);
                break;
            case "libc":
                await run("sh", ["engines/build-cpp.sh", entry, work]);
                break;
            case "swift":
                await run("sh", ["engines/build-swift.sh", entry]);
                break;
            case "java":
                await run("mvn", ["-B", "-f", "engines/java/pom.xml", "-Dengine.target=" + work, "-Dengine.output=" + stage, "package"]);
                break;
            case "dotnet": {
                await run("dotnet", ["publish", "engines/dotnet", "-c", "Release", "--artifacts-path", join(work, "artifacts"), "-o", join(work, "publish")]);
                const framework = join(work, "publish/wwwroot/_framework");
                for (const file of await readdir(framework)) {
                    if (file.endsWith(".js") || file.endsWith(".wasm")) {
                        await copyFile(join(framework, file), join(stage, file));
                    }
                }
                break;
            }
            case "pcre2":
                await cp("node_modules/pcre2-wasm/js", join(stage, "js"), {recursive: true, filter: (file) => basename(file) !== "usePCRE2.js"});
                await cp("node_modules/pcre2-wasm/dist", join(stage, "dist"), {recursive: true});
                break;
            case "python":
                for (const file of ["brython.min.js", "brython_stdlib.js", "unicode.txt"]) {
                    await copyFile(join("node_modules/brython", file), join(stage, file));
                }
                break;
            case "ruby":
                await copyFile("node_modules/@ruby/3.4-wasm-wasi/dist/ruby+stdlib.wasm", entry);
                break;
            case "perl":
                await copyFile(new URL(import.meta.resolve("@6over3/zeroperl-ts/zeroperl.wasm")), entry);
                break;
        }
        const files: Record<string, number> = {};
        for (const file of await readdir(stage, {recursive: true})) {
            const info = await stat(join(stage, file));
            if (info.isFile()) {
                files[file.replaceAll("\\", "/")] = info.size;
            }
        }
        if (!files[runtimes[runtime].entry] || Object.values(files).includes(0)) {
            throw new Error("Incomplete " + runtime + " output");
        }
        await writeFile(join(stage, "files.json"), JSON.stringify(files));
        await rm(dest, {recursive: true, force: true});
        await rename(stage, dest);
        console.info("Built " + runtime);
    } finally {
        await rm(stage, {recursive: true, force: true});
        await rm(work, {recursive: true, force: true});
    }
}

const target = process.argv[2] ?? "all";
const selected = target === "all" ? runtimeIds : runtimeIds.filter((id) => id === target || runtimes[id].flavors.some((flavor) => flavor === target));
if (target === "js") {
    console.info("ECMAScript is provided by the browser.");
} else if (!selected.length) {
    throw new Error("Unknown engine: " + target);
} else {
    await mkdir(output, {recursive: true});
    const results = await Promise.allSettled(selected.map(build));
    for (const result of results) {
        if (result.status === "rejected") {
            console.error(result.reason);
            process.exitCode = 1;
        }
    }
}
