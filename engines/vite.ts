import {relative, resolve, sep} from "node:path";
import {createLogger, type Plugin} from "vite";
import {engines, type EngineId} from "../src/engines/catalog.ts";
import {available, output, runtimeIds, runtimes, type Runtime} from "./runtimes.ts";

export function engineBuilds(): Plugin {
    let installed: Runtime[] = [];
    return {
        name: "engine-builds",
        config(config, {command}) {
            installed = runtimeIds.filter(available);
            const flavors = new Set<EngineId>(["js"]);
            for (const id of installed) {
                runtimes[id].flavors.forEach((flavor) => flavors.add(flavor));
            }
            const ids = Object.keys(engines) as EngineId[];
            const missing = ids.filter((id) => !flavors.has(id));
            if (missing.length) {
                const message = "Missing engine builds: " + missing.map((id) => engines[id][0]).join(", ") + ". Run npm run engines:buildAll or build an individual engine.";
                if (command === "build" && process.env.CI && process.env.CI !== "false") {
                    throw new Error(message);
                }
                (config.customLogger ?? createLogger()).warn(message);
            }
            return {define: {__AVAILABLE_ENGINES__: JSON.stringify(ids.filter((id) => flavors.has(id)))}};
        },
        configureServer(server) {
            let timer: ReturnType<typeof setTimeout>;
            const root = resolve(output);
            server.watcher.add(root);
            server.watcher.on("all", (_event, file) => {
                const group = relative(root, file).split(sep)[0];
                if (!runtimeIds.some((id) => id === group)) {
                    return;
                }
                clearTimeout(timer);
                timer = setTimeout(() => {
                    if (runtimeIds.some((id) => available(id) !== installed.includes(id))) {
                        void server.restart();
                    }
                }, 100);
            });
            server.httpServer?.once("close", () => clearTimeout(timer));
        }
    };
}
