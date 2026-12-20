import type { Worker } from "tesseract.js";

import type { Scan } from "@/lib/receipts/image";
import type { ReceiptLine } from "@/lib/receipts/parse";

/** Reading a receipt inside the browser: the photo goes nowhere. Client only. */

/** Filled by `npm run ocr-assets`. */
const ASSETS = "/ocr";
const LANGUAGE = "ind";

let pending: Promise<Worker> | null = null;

async function startWorker(): Promise<Worker> {
  const { createWorker, OEM, PSM } = await import("tesseract.js");
  const base = `${window.location.origin}${ASSETS}`;
  const worker = await createWorker(LANGUAGE, OEM.LSTM_ONLY, {
    workerPath: `${base}/worker.min.js`,
    corePath: base,
    langPath: base,
    workerBlobURL: false,
  });
  // One block keeps a label and the figure at the far end of its row on one line.
  await worker.setParameters({
    tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
    preserve_interword_spaces: "1",
  });
  return worker;
}

/** One engine for the page; a failed start is forgotten so the next photo tries again. */
function sharedWorker(): Promise<Worker> {
  pending ??= startWorker().catch((error: unknown) => {
    pending = null;
    throw error;
  });
  return pending;
}

export async function readLines(scan: Scan): Promise<readonly ReceiptLine[]> {
  const worker = await sharedWorker();
  const { data } = await worker.recognize(scan.canvas, {}, { blocks: true });
  return (data.blocks ?? []).flatMap((block) =>
    block.paragraphs.flatMap((paragraph) =>
      paragraph.lines.map(({ text, confidence, words }) => {
        const figures = words.filter((word) => /\d/.test(word.text));
        return {
          text: text.trim(),
          confidence,
          figureConfidence: figures.length
            ? Math.min(...figures.map((word) => word.confidence))
            : 0,
        };
      }),
    ),
  );
}
