/**
 * Puts the OCR engine in `public/ocr`, so a browser reading a receipt asks
 * nobody but this app for it. Left alone, tesseract.js fetches all of it from a CDN.
 */
import { copyFile, mkdir } from "node:fs/promises";
import { basename, join } from "node:path";

const TARGET = join("public", "ocr");
const CORE = join("node_modules", "tesseract.js-core");

const FILES = [
  join("node_modules", "tesseract.js", "dist", "worker.min.js"),
  // The worker picks one of these by what the browser's WebAssembly can do.
  join(CORE, "tesseract-core-lstm.wasm.js"),
  join(CORE, "tesseract-core-simd-lstm.wasm.js"),
  join(CORE, "tesseract-core-relaxedsimd-lstm.wasm.js"),
  join("node_modules", "@tesseract.js-data", "ind", "4.0.0_best_int", "ind.traineddata.gz"),
];

await mkdir(TARGET, { recursive: true });
await Promise.all(FILES.map((file) => copyFile(file, join(TARGET, basename(file)))));
console.log(`${FILES.length} OCR files copied to ${TARGET}`);
