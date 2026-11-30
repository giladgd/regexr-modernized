import {lang} from "../lang/language";
import {solve} from "./solve";
import type {SolveRequest, SolveResult} from "../types";
import type {EngineId} from "../engines/catalog";

export class BrowserSolver {
    private worker?: Worker;
    private engine?: EngineId;
    private ready = false;
    private running = false;
    private pending?: {request: SolveRequest, callback: (result: SolveResult) => void};
    private timeout?: ReturnType<typeof setTimeout>;

    public solve(request: SolveRequest, callback: (result: SolveResult) => void) {
        this.pending = {request, callback};
        if (!window.Worker) {
            callback(request.engine === "js" ? solve(request) :
                {mode: request.mode, matches: [], time: null, error: {id: "engineload", message: lang.unableToRun}});
            return;
        }
        if (request.engine !== this.engine || !this.worker) {
            this.reset();
            this.pending = {request, callback};
            this.engine = request.engine;
            const worker = this.worker = new Worker(new URL("./RegExWorker.ts", import.meta.url), {type: "module"});
            worker.onmessage = (evt: MessageEvent<"ready" | SolveResult | {loadError: string}>) => {
                if (worker !== this.worker) {
                    return;
                }
                if (evt.data === "ready") {
                    clearTimeout(this.timeout);
                    this.ready = true;
                    this.run();
                } else if ("loadError" in evt.data) {
                    this.fail(evt.data.loadError);
                }
            };
            worker.onerror = () => {
                if (worker === this.worker) {
                    this.fail(lang.unableToRun);
                }
            };
            this.timeout = setTimeout(() => this.fail(lang.unableToRun), 120000);
            worker.postMessage(request.engine);
        } else {
            this.run();
        }
    }

    private run() {
        if (!this.ready || this.running || !this.pending) {
            return;
        }
        const current = this.pending, worker = this.worker!;
        this.running = true;
        worker.onmessage = (evt: MessageEvent<SolveResult>) => {
            if (worker !== this.worker) {
                return;
            }
            clearTimeout(this.timeout);
            this.running = false;
            if (this.pending === current) {
                this.pending = undefined;
                current.callback(evt.data);
            } else {
                this.run();
            }
        };
        this.timeout = setTimeout(() => {
            const next = this.pending;
            this.reset();
            if (next && next !== current) {
                this.solve(next.request, next.callback);
            } else {
                this.pending = undefined;
                current.callback({mode: current.request.mode, matches: [], time: null, error: {id: "timeout"}});
            }
        }, 250);
        worker.postMessage(current.request);
    }

    private fail(message: string) {
        const next = this.pending;
        this.reset();
        this.pending = undefined;
        next?.callback({mode: next.request.mode, matches: [], time: null, error: {id: "engineload", message: lang.unableToRun + " " + message}});
    }

    public reset() {
        this.pending = undefined;
        clearTimeout(this.timeout);
        this.worker?.terminate();
        this.worker = undefined;
        this.ready = this.running = false;
    }
}
