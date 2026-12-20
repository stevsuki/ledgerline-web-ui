"use client";

import { useRef, useState } from "react";

import { FormBanner, type BannerTone } from "@/components/auth/form-feedback";
import { ReceiptCamera } from "@/components/transactions/receipt-camera";
import { Icon } from "@/components/ui/icon";
import { useT } from "@/lib/i18n/client";
import { readWithGroqAction } from "@/lib/receipts/actions";
import type { GroqFailure } from "@/lib/receipts/groq";
import { forUpload, scanReceipt } from "@/lib/receipts/image";
import { readLines } from "@/lib/receipts/ocr";
import { isLegible, isTotalSure, parseReceipt, type ReceiptReading } from "@/lib/receipts/parse";

/**
 * A receipt, photographed or picked, read into the form under it.
 *
 * The browser reads it first and the photo stays on the device. Sending it to
 * an outside AI is a second step somebody has to ask for, beside the line that
 * says where it goes. Either way the form is only filled in, never saved.
 */

const AI_ERRORS: Readonly<Record<GroqFailure, string>> = {
  "no-key": "AI reading is not set up on this server.",
  "bad-key": "AI reading is not set up on this server.",
  quota: "The free AI quota is used up for now. Wait a minute and try again, or fill the form in by hand.",
  unreachable: "The AI service did not answer. Try again, or fill the form in by hand.",
  unreadable: "The AI could not read this receipt. Retake the photo, or fill the form in by hand.",
};

const EMPTY = "Nothing could be read from this receipt. Retake the photo, or fill the form in by hand.";
const DOUBTFUL = "The photo is hard to read, so the figures may be wrong. Retake it closer and steady, in good light.";
const PARTIAL = "Some of it could not be read. Fill in what is missing.";
const UNSURE_TOTAL =
  "The total may be misread. Check every digit against the receipt before saving.";
const CHECK = "The form is filled in. Check it against the receipt before saving.";

type Busy = "" | "device" | "ai";
type Message = { readonly tone: BannerTone; readonly text: string };

function messageFor(
  { merchant, total, date }: ReceiptReading,
  { isClear, isSure }: { readonly isClear: boolean; readonly isSure: boolean },
): Message {
  if (!merchant && !total && !date) return { tone: "error", text: EMPTY };
  if (!isClear) return { tone: "warning", text: DOUBTFUL };
  if (total && !isSure) return { tone: "warning", text: UNSURE_TOTAL };
  return merchant && total && date
    ? { tone: "notice", text: CHECK }
    : { tone: "warning", text: PARTIAL };
}

export function ReceiptScan({
  canAskAi,
  startsOpen,
  onRead,
}: {
  /** Whether this server has a key for it. */
  readonly canAskAi: boolean;
  /** Opened from a Scan button, so the camera is what was asked for. */
  readonly startsOpen: boolean;
  readonly onRead: (reading: ReceiptReading) => void;
}) {
  const t = useT();
  const fileRef = useRef<HTMLInputElement>(null);
  // A slow answer about an earlier photo must not land on a later one.
  const turn = useRef(0);
  const [isCameraOpen, setCameraOpen] = useState(startsOpen);
  const [scanUrl, setScanUrl] = useState("");
  const [busy, setBusy] = useState<Busy>("");
  const [message, setMessage] = useState<Message | null>(null);

  async function run(kind: Busy, work: (isCurrent: () => boolean) => Promise<Message | null>) {
    turn.current += 1;
    const mine = turn.current;
    const isCurrent = () => turn.current === mine;
    setBusy(kind);
    setMessage(null);
    const result = await work(isCurrent);
    if (isCurrent()) {
      setMessage(result);
      setBusy("");
    }
  }

  function pick(file: Blob | undefined) {
    if (!file) return;
    setCameraOpen(false);
    void run("device", async (isCurrent) => {
      setScanUrl("");
      try {
        const scan = await scanReceipt(file);
        if (!isCurrent()) return null;
        setScanUrl(forUpload(scan));
        const lines = await readLines(scan);
        if (!isCurrent()) return null;
        const reading = parseReceipt(lines, new Date());
        onRead(reading);
        return messageFor(reading, {
          isClear: isLegible(lines),
          isSure: reading.total !== null && isTotalSure(lines, reading.total),
        });
      } catch (error) {
        console.error("a receipt could not be read on this device", error);
        return {
          tone: "error",
          text: "This photo could not be read here. Use a JPG or PNG, or fill the form in by hand.",
        };
      }
    });
  }

  function askAi() {
    void run("ai", async (isCurrent) => {
      try {
        const answer = await readWithGroqAction(scanUrl);
        if (!isCurrent()) return null;
        if (!answer.ok) return { tone: "error", text: AI_ERRORS[answer.reason] };
        onRead(answer.reading);
        return messageFor(answer.reading, { isClear: true, isSure: true });
      } catch {
        return { tone: "error", text: AI_ERRORS.unreachable };
      }
    });
  }

  return (
    <div>
      <span className="panel-kicker">{t("From a receipt")}</span>
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          type="button"
          className="btn btn-secondary text-note"
          disabled={busy !== "" || isCameraOpen}
          onClick={() => setCameraOpen(true)}
        >
          <Icon name="scan" size={14} />{t("Scan with camera")}</button>
        <button
          type="button"
          className="btn btn-secondary text-note"
          disabled={busy !== ""}
          onClick={() => fileRef.current?.click()}
        >
          <Icon name="plus" size={14} />{t("Upload a photo")}</button>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        tabIndex={-1}
        aria-label={t("Upload a photo")}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          pick(file);
        }}
      />

      {isCameraOpen ? (
        <ReceiptCamera onTake={pick} onClose={() => setCameraOpen(false)} />
      ) : null}

      {busy === "device" ? (
        <p role="status" className="text-meta text-muted mt-2">{t("Reading the receipt on this device…")}</p>
      ) : null}

      {scanUrl ? (
        <div className="inset mt-2 flex flex-col gap-3 p-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- a data URL, nothing to optimise */}
          <img
            src={scanUrl}
            alt={t("The scanned receipt")}
            className="max-h-64 w-full object-contain"
          />
          {message ? <FormBanner tone={message.tone} message={t(message.text)} /> : null}
          {canAskAi ? (
            <div className="flex flex-col items-start gap-1.5">
              <button
                type="button"
                className="btn btn-secondary text-accent text-note"
                disabled={busy !== ""}
                onClick={askAi}
              >
                {busy === "ai" ? t("Reading…") : t("Read with AI")}
              </button>
              <p className="text-meta text-muted">{t("Not right? This sends the scan above to Groq, an AI service outside Ledgerline. Skip it for anything sensitive.")}</p>
            </div>
          ) : null}
        </div>
      ) : message ? (
        <div className="mt-2">
          <FormBanner tone={message.tone} message={t(message.text)} />
        </div>
      ) : null}
    </div>
  );
}
