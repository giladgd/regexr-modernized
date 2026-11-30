import {execFileSync, spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {mkdirSync, readFileSync} from "node:fs";
import {resolve} from "node:path";
import {output, runtimeIds} from "./runtimes.ts";

const target = process.argv[2] ?? "all";
if (target !== "all" && !runtimeIds.some((id) => id === target)) {
    throw new Error("Unknown runtime: " + target);
}
const needsPackages = ["pcre2", "python", "ruby", "perl"].includes(target);
const toolchain = needsPackages ? "packages" : target;
const dockerfile = readFileSync(new URL("./Dockerfile", import.meta.url));
const image = "regexr-engine-builder:" + toolchain + "-" + createHash("sha256").update(dockerfile)
    .digest("hex")
    .slice(0, 16);
const inspected = spawnSync("docker", ["image", "inspect", image], {stdio: "ignore"});
if (inspected.error) {
    throw inspected.error;
}
if (inspected.status !== 0) {
    execFileSync("docker", ["build", "--build-arg", "TOOLCHAIN=" + toolchain, "-t", image, "-"], {
        input: dockerfile, stdio: ["pipe", "inherit", "inherit"]
    });
}
mkdirSync(output, {recursive: true});
const args = ["run", "--rm", "--init"];
if (process.getuid && process.getgid) {
    args.push("--user", process.getuid() + ":" + process.getgid());
}
for (const path of ["engines", "package.json", "package-lock.json", output]) {
    args.push("--mount", "type=bind,source=" + resolve(path) + ",target=/work/" + path + (path === output ? "" : ",readonly"));
}
const script = target === "all" ? "engines:buildAll" : "engines:build:" + target;
if (target === "all" || needsPackages) {
    args.push(image, "sh", "-c", 'npm ci --omit=dev --ignore-scripts --no-audit --no-fund && exec npm run "$1"', "sh", script);
} else {
    args.push(image, "npm", "run", script);
}
execFileSync("docker", args, {stdio: "inherit"});
