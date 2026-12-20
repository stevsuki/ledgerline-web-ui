import { findPaper, flatten, whiten, type Grey, type Quad } from "@/lib/receipts/paper";

/** Turning a photo of a receipt into a scan of one, inside the browser. Client only. */

/** Read large, so a receipt that fills half the photo still has enough pixels for small print. */
const PHOTO_SIDE = 3200;
/** Enough for small print, and well under a Vercel request once it is a JPEG. */
const SCAN_SIDE = 2000;
/** The paper is looked for on a thumbnail: print blurs away and the outline stays. */
const OUTLINE_SIDE = 360;
const JPEG_QUALITY = 0.85;

export type Scan = {
  readonly canvas: HTMLCanvasElement;
  /** False when the paper could not be told from its background, and all of the photo was kept. */
  readonly isCropped: boolean;
};

type Source = ImageBitmap | HTMLCanvasElement | HTMLVideoElement;

/** A video's `width` is the size of its box on the page, not of its picture. */
function sizeOf(source: Source): { readonly width: number; readonly height: number } {
  return source instanceof HTMLVideoElement
    ? { width: source.videoWidth, height: source.videoHeight }
    : source;
}

function drawn(
  source: Source,
  longestSide: number,
): { readonly canvas: HTMLCanvasElement; readonly context: CanvasRenderingContext2D } {
  const { width, height } = sizeOf(source);
  const scale = Math.min(1, longestSide / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) {
    throw new Error("canvas is unavailable");
  }
  // A transparent PNG would otherwise come out as black paper.
  context.fillStyle = "white";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingQuality = "high";
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return { canvas, context };
}

function greyOf(source: Source, longestSide: number): Grey {
  const { canvas, context } = drawn(source, longestSide);
  const { width, height } = canvas;
  const pixels = context.getImageData(0, 0, width, height).data;
  const data = new Uint8ClampedArray(width * height);
  for (let at = 0; at < data.length; at += 1) {
    data[at] = pixels[at * 4] * 0.299 + pixels[at * 4 + 1] * 0.587 + pixels[at * 4 + 2] * 0.114;
  }
  return { data, width, height };
}

function canvasOf({ data, width, height }: Grey): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("canvas is unavailable");
  }
  const image = context.createImageData(width, height);
  for (let at = 0; at < data.length; at += 1) {
    image.data.fill(data[at], at * 4, at * 4 + 3);
    image.data[at * 4 + 3] = 255;
  }
  context.putImageData(image, 0, 0);
  return canvas;
}

function enlarged(quad: Quad, scale: number): Quad {
  const [tl, tr, br, bl] = quad.map(({ x, y }) => ({ x: x * scale, y: y * scale }));
  return [tl, tr, br, bl];
}

/** Throws when the browser cannot decode the file, as with HEIC outside Safari. */
export async function scanReceipt(file: Blob): Promise<Scan> {
  const bitmap = await createImageBitmap(file);
  const photo = greyOf(bitmap, PHOTO_SIDE);
  const outline = greyOf(bitmap, OUTLINE_SIDE);
  bitmap.close();

  const paper = findPaper(outline);
  const flat = paper ? flatten(photo, enlarged(paper, photo.width / outline.width)) : photo;
  return {
    canvas: drawn(canvasOf(whiten(flat)), SCAN_SIDE).canvas,
    isCropped: paper !== null,
  };
}

export type FrameOutline = {
  readonly paper: Quad | null;
  /** What the corners are measured in. */
  readonly width: number;
  readonly height: number;
};

/** Where the receipt is in what the camera sees right now. */
export function findInFrame(video: HTMLVideoElement): FrameOutline | null {
  if (video.videoWidth === 0) return null;
  const frame = greyOf(video, OUTLINE_SIDE);
  return { paper: findPaper(frame), width: frame.width, height: frame.height };
}

/** The current frame, whole, to be scanned like any other photo. */
export function photoOf(video: HTMLVideoElement): Promise<Blob> {
  const { canvas } = drawn(video, PHOTO_SIDE);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("empty frame"))), "image/png");
  });
}

/** Only the scan is sent: no background, and none of the location a phone stores in a photo. */
export function forUpload({ canvas }: Scan): string {
  return canvas.toDataURL("image/jpeg", JPEG_QUALITY);
}
