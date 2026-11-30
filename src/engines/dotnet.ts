import {engineAsset} from "./asset";
import {batchSolver, type Batch} from "./batch";

type Dotnet = {create: () => Promise<{
    getAssemblyExports: (name: string) => Promise<{Program: {Find: (...args: Parameters<Batch>) => string}}>
}>};

export async function load() {
    Object.assign(self, {dotnetSidecar: true});
    const {dotnet}: {dotnet: Dotnet} = await import(/* @vite-ignore */ engineAsset("dotnet/dotnet.js"));
    const runtime = await dotnet.create();
    const {Program} = await runtime.getAssemblyExports("Regexr");
    return batchSolver((...args) => JSON.parse(Program.Find(...args)));
}
