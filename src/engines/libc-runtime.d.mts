type ByteMatch = {start: number, end: number, groups: (string | null)[]};
export default function init(): Promise<{
    find: (engine: string, pattern: string, flags: string, subjects: string[], all: boolean) => ByteMatch[][] | string
}>;
