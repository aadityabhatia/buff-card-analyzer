import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { gzipSync } from "node:zlib";

const distDirectory = resolve("dist");
const budgetBytes = 50_000;

function collectAssets(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return collectAssets(path);
    return /\.(?:js|css)$/.test(entry.name) ? [path] : [];
  });
}

const assets = collectAssets(distDirectory);
if (assets.length === 0) {
  throw new Error(`No JavaScript or CSS assets found under ${distDirectory}`);
}

const compressedBytes = assets.reduce(
  (total, path) => total + gzipSync(readFileSync(path)).byteLength,
  0,
);
console.log(
  `Gzipped JS + CSS: ${compressedBytes.toLocaleString("en-US")} bytes (${(compressedBytes / 1000).toFixed(2)} kB) across ${assets.map((path) => relative(distDirectory, path)).join(", ")}`,
);

if (compressedBytes >= budgetBytes) {
  throw new Error(
    `Bundle exceeds the ${budgetBytes.toLocaleString("en-US")}-byte gzip budget`,
  );
}
