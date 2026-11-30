import {Directory, File, OpenFile, PreopenDirectory, WASI} from "@bjorn3/browser_wasi_shim";
import {engineAsset} from "./asset";
import {batchSolver} from "./batch";
import type {NativeMatch} from "./matcher";

type Perl = {
    memory: WebAssembly.Memory, _initialize: () => void, zeroperl_init: () => number,
    zeroperl_eval: (source: number, context: number, count: number, args: number) => number,
    zeroperl_flush: () => number, zeroperl_last_error: () => number, malloc: (size: number) => number
};

const program = String.raw`use strict;
no re 'eval';
sub decode_field { my $s = pack("H*", $_[0]); utf8::decode($s); return $s }
sub encode_field { return "-" unless defined $_[0]; my $s = $_[0]; utf8::encode($s); return unpack("H*", $s) }
my $input = "";
while (sysread(STDIN, my $chunk, 65536)) { $input .= $chunk }
my ($flags, $all, $pattern, @texts) = split /\n/, $input, -1;
$flags =~ tr/imsx//cd;
$pattern = decode_field($pattern);
my $rx = qr/(?$flags:$pattern)/;
for my $i (0..$#texts) {
    my $text = decode_field($texts[$i]);
    while ($text =~ /$rx/g) {
        my @starts = @-;
        my @ends = @+;
        my @values = map { encode_field(defined $starts[$_] ? substr($text, $starts[$_], $ends[$_] - $starts[$_]) : undef) } 0..$#ends;
        my @names = map { encode_field($_) . ":" . encode_field($+{$_}) } keys %+;
        print join("\t", $i, $starts[0], join(",", @values), join(",", @names)), "\n";
        last unless $all;
    }
}
1`;

export async function load() {
    const module = await WebAssembly.compileStreaming(fetch(engineAsset("perl/perl.wasm")));
    const encoder = new TextEncoder(), decoder = new TextDecoder();
    const stdin = new File([]), stdout = new File([]), stderr = new File([]);
    const wasi = new WASI(["zeroperl"], [], [...[stdin, stdout, stderr].map((f) => new OpenFile(f)), new PreopenDirectory("/", new Map([["dev", new Directory(new Map([["null", new File([])]]))]]))]);
    const instance = new WebAssembly.Instance(module, {"wasi_snapshot_preview1": wasi.wasiImport, env: {"call_host_function": () => 0}});
    const perl = instance.exports as Perl;
    wasi.initialize({exports: perl});
    if (perl.zeroperl_init()) {
        const memory = new Uint8Array(perl.memory.buffer), start = perl.zeroperl_last_error();
        throw new Error("Perl initialization failed: " + decoder.decode(stderr.data) + decoder.decode(memory.subarray(start, memory.indexOf(0, start))));
    }
    const code = encoder.encode(program + "\0"), source = perl.malloc(code.length);
    new Uint8Array(perl.memory.buffer).set(code, source);
    const hex = (str: string) => Array.from(encoder.encode(str), (b) => b.toString(16).padStart(2, "0")).join("");
    const unhex = (str: string) => (str === "-" ? null : decoder.decode(Uint8Array.from(str.match(/../g) ?? [], (v) => parseInt(v, 16))));
    return batchSolver((pattern, flags, subjects, all) => {
        wasi.fds[0] = new OpenFile(new File(encoder.encode([flags, Number(all), hex(pattern), ...subjects.map(hex)].join("\n"))));
        const out = new File([]);
        wasi.fds[1] = new OpenFile(out);
        const rc = perl.zeroperl_eval(source, 0, 0, 0);
        if (rc) {
            const memory = new Uint8Array(perl.memory.buffer), start = perl.zeroperl_last_error();
            throw new Error(decoder.decode(memory.subarray(start, memory.indexOf(0, start))));
        }
        perl.zeroperl_flush();
        const results: NativeMatch[][] = subjects.map(() => []);
        const positions = subjects.map((text) => {
            const offsets = [0];
            for (const char of text) {
                offsets.push(offsets[offsets.length - 1] + char.length);
            }
            return offsets;
        });
        for (const row of decoder.decode(out.data).split("\n")) {
            if (!row) {
                continue;
            }
            const [i, start, values, names] = row.split("\t");
            results[Number(i)].push({index: positions[Number(i)][Number(start)], values: values.split(",").map(unhex),
                names: Object.fromEntries(names ? names.split(",").map((pair) => pair.split(":").map(unhex)) : [])});
        }
        return results;
    });
}
