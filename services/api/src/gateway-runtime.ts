// Compatibility shim for the Graftcode Gateway's embedded Node.js 22.18 (Gateway v1.5.2), loaded
// first by src/receiver.ts only. Never imported by plain Node, scripts or Next.js.
//
// Observed (Hour 3, Gate 1 spike 1; decision log): the embedded runtime is built without ICU.
// Prisma 7's query-compiler WASM glue creates `new TextDecoder("utf-8", { fatal: true })`, which
// such a runtime rejects with ERR_NO_ICU, so every query failed. The shim activates only when that
// exact construction throws ERR_NO_ICU, and then drops the `fatal` flag. Effect: invalid UTF-8
// decodes to U+FFFD instead of throwing. The WASM glue only decodes UTF-8 produced by Prisma's
// own Rust code, so valid input decodes identically.
const NativeTextDecoder = globalThis.TextDecoder;

function needsShim(): boolean {
  try {
    new NativeTextDecoder("utf-8", { fatal: true });
    return false;
  } catch (error) {
    return (error as { code?: unknown } | null)?.code === "ERR_NO_ICU";
  }
}

export const textDecoderShimActive = needsShim();

if (textDecoderShimActive) {
  class NonFatalTextDecoder extends NativeTextDecoder {
    constructor(label?: string, options?: { fatal?: boolean; ignoreBOM?: boolean }) {
      super(label, { ...options, fatal: false });
    }
  }
  globalThis.TextDecoder = NonFatalTextDecoder as typeof globalThis.TextDecoder;
}
