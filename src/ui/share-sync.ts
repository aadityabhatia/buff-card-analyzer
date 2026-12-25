import {
  decodeShareBody,
  encodeSharePayload,
  parseShareHash,
  parseSharePayload,
  serializeSharePayload,
  type SharePayload,
} from "../core/share/share-url.js";
import type { AppState } from "./store.js";

export const SHARE_HASH_PREFIX = "#share=";

export { parseShareHash };

export function readShareHash(): string | undefined {
  const hash = window.location.hash;
  return hash.startsWith(SHARE_HASH_PREFIX) ||
    hash.startsWith("#r") ||
    hash.startsWith("#d")
    ? hash
    : undefined;
}

function encodeBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function decodeUtf8(bytes: Uint8Array): string | undefined {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return undefined;
  }
}

function combineChunks(chunks: readonly Uint8Array[]): Uint8Array {
  let total = 0;
  for (const chunk of chunks) total += chunk.byteLength;
  const combined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return combined;
}

async function decompressDeflateRaw(bytes: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream !== "function")
    throw new Error("DecompressionStream unavailable");
  const stream = new DecompressionStream("deflate-raw" as CompressionFormat);
  const writer = stream.writable.getWriter();
  const reader = stream.readable.getReader();
  const chunks: Uint8Array[] = [];
  const writeDone = (async () => {
    await writer.write(new Uint8Array(bytes));
    await writer.close();
  })();
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    if (value) chunks.push(value as Uint8Array);
  }
  await writeDone;
  return combineChunks(chunks);
}

async function compressDeflateRaw(bytes: Uint8Array): Promise<Uint8Array> {
  if (typeof CompressionStream !== "function")
    throw new Error("CompressionStream unavailable");
  const stream = new CompressionStream("deflate-raw" as CompressionFormat);
  const writer = stream.writable.getWriter();
  const reader = stream.readable.getReader();
  const chunks: Uint8Array[] = [];
  const writeDone = (async () => {
    await writer.write(new Uint8Array(bytes));
    await writer.close();
  })();
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    if (value) chunks.push(value as Uint8Array);
  }
  await writeDone;
  return combineChunks(chunks);
}

export async function decodeSharePayloadAsync(
  payloadText: string,
  decompress: (inputBytes: Uint8Array) => Promise<Uint8Array>,
): Promise<SharePayload | undefined> {
  try {
    const parts = parseShareHash(payloadText);
    if (!parts) return undefined;
    const encodedBytes = decodeShareBody(parts.body);
    if (!encodedBytes) return undefined;
    const bytes =
      parts.marker === "d" ? await decompress(encodedBytes) : encodedBytes;
    const text = decodeUtf8(bytes);
    return text === undefined ? undefined : parseSharePayload(text);
  } catch {
    return undefined;
  }
}

export async function decodeShareHashAsync(): Promise<
  SharePayload | undefined
> {
  try {
    const hash = readShareHash();
    if (!hash) return undefined;
    return await decodeSharePayloadAsync(hash, decompressDeflateRaw);
  } catch {
    return undefined;
  }
}

export async function encodeShareHashAsync(state: AppState): Promise<boolean> {
  try {
    const payload = state.sharePayload();
    if (!payload) return false;
    const text = serializeSharePayload(payload);
    let token: string;
    if (typeof CompressionStream === "function") {
      try {
        const compressed = await compressDeflateRaw(
          new TextEncoder().encode(text),
        );
        token = `#d${encodeBase64Url(compressed)}`;
      } catch {
        token = encodeSharePayload(payload);
      }
    } else {
      token = encodeSharePayload(payload);
    }
    const url = new URL(window.location.href);
    url.hash = token;
    history.replaceState(null, "", url);
    return true;
  } catch {
    // Sharing is an enhancement; failures must not interrupt the scheduler.
    return false;
  }
}
