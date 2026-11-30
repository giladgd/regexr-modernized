import {DefaultRubyVM} from "@ruby/wasm-wasi/dist/browser";
import {engineAsset} from "./asset";
import {batchSolver, type Batch} from "./batch";

export async function load() {
    const module = await WebAssembly.compileStreaming(fetch(engineAsset("ruby/ruby.wasm")));
    const {vm} = await DefaultRubyVM(module, {consolePrint: false});
    const find = vm.eval(`require "json"
lambda do |input|
    pattern, flags, subjects, all = JSON.parse(input.to_s)
    options = 0
    options |= Regexp::IGNORECASE if flags.include?("i")
    options |= Regexp::MULTILINE if flags.include?("m")
    options |= Regexp::EXTENDED if flags.include?("x")
    rx = Regexp.new(pattern, options)
    results = subjects.map do |text|
        items = []
        text.scan(rx) do
            m = Regexp.last_match
            items << {index: m.begin(0), values: m.to_a, names: m.named_captures}
            break unless all
        end
        items
    end
    JSON.generate(results)
end`);
    return batchSolver((pattern, flags, subjects, all) => {
        const results: ReturnType<Batch> = JSON.parse(find.call("call", vm.wrap(JSON.stringify([pattern, flags, subjects, all]))).toString());
        if (typeof results !== "string") {
            results.forEach((items, i) => {
                const offsets = [0];
                for (const char of subjects[i]) {
                    offsets.push(offsets[offsets.length - 1] + char.length);
                }
                items.forEach((item) => item.index = offsets[item.index]);
            });
        }
        return results;
    });
}
