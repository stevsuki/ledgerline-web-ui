"use client";

import { useEffect, useRef, useState } from "react";

import { FormBanner } from "@/components/auth/form-feedback";
import { useT } from "@/lib/i18n/client";
import { findInFrame, photoOf, type FrameOutline } from "@/lib/receipts/image";

/**
 * A live viewfinder that outlines the receipt it sees. Frames are looked at on
 * the device and dropped; only the one that is taken is kept.
 */

/** Asked for, not required: a camera that has less gives what it has. */
const WANTED: MediaStreamConstraints = {
  audio: false,
  video: {
    facingMode: { ideal: "environment" },
    width: { ideal: 2560 },
    height: { ideal: 1440 },
  },
};

/** Often enough to follow a hand, seldom enough to leave a cheap phone cool. */
const LOOK_EVERY_MS = 400;

const NO_CAMERA = "No camera could be opened here. Upload a photo instead.";
const REFUSED = "The camera is blocked for this site. Allow it in the browser's address bar, or upload a photo.";

function reasonFor(error: unknown): string {
  return error instanceof DOMException && error.name === "NotAllowedError" ? REFUSED : NO_CAMERA;
}

async function openCamera(): Promise<MediaStream> {
  // Absent altogether on a page that is not served over HTTPS.
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("no camera access on this page");
  }
  return navigator.mediaDevices.getUserMedia(WANTED);
}

export function ReceiptCamera({
  onTake,
  onClose,
}: {
  readonly onTake: (photo: Blob) => void;
  readonly onClose: () => void;
}) {
  const t = useT();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isLive, setLive] = useState(false);
  const [outline, setOutline] = useState<FrameOutline | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let isOver = false;
    let stream: MediaStream | null = null;
    const stop = () => stream?.getTracks().forEach((track) => track.stop());

    openCamera()
      .then(async (opened) => {
        stream = opened;
        const video = videoRef.current;
        // Closed while the permission question was still up: let the camera go.
        if (isOver || !video) {
          stop();
          return;
        }
        video.srcObject = opened;
        await video.play();
        if (!isOver) setLive(true);
      })
      .catch((reason: unknown) => {
        stop();
        if (!isOver) setError(reasonFor(reason));
      });

    return () => {
      isOver = true;
      stop();
    };
  }, []);

  useEffect(() => {
    if (!isLive) return;
    const timer = setInterval(() => {
      if (videoRef.current && !document.hidden) setOutline(findInFrame(videoRef.current));
    }, LOOK_EVERY_MS);
    return () => clearInterval(timer);
  }, [isLive]);

  async function take() {
    if (!videoRef.current) return;
    try {
      onTake(await photoOf(videoRef.current));
    } catch (reason) {
      console.error("the frame could not be taken", reason);
      setError(NO_CAMERA);
    }
  }

  return (
    <div className="inset mt-2 flex flex-col gap-3 p-3">
      {error ? (
        <FormBanner tone="error" message={t(error)} />
      ) : (
        <>
          <div className="bg-bg relative overflow-hidden rounded-[var(--radius-control)]">
            <video
              ref={videoRef}
              muted
              playsInline
              aria-label={t("Camera view")}
              className="max-h-[40dvh] min-h-48 w-full object-contain"
            />
            {/* The same box and the same fit as the video, so the outline lies on the paper. */}
            {outline?.paper ? (
              <svg
                aria-hidden="true"
                viewBox={`0 0 ${outline.width} ${outline.height}`}
                className="text-accent pointer-events-none absolute inset-0 size-full"
              >
                <polygon
                  points={outline.paper.map(({ x, y }) => `${x},${y}`).join(" ")}
                  fill="currentColor"
                  fillOpacity={0.15}
                  stroke="currentColor"
                  strokeWidth={3}
                  strokeLinejoin="round"
                />
              </svg>
            ) : null}
          </div>
          <p className="text-meta text-muted">
            {!isLive
              ? t("Opening the camera…")
              : outline?.paper
                ? t("Receipt found. Hold still and take it.")
                : t("Lay the receipt flat on something dark and fit all of it in view.")}
          </p>
        </>
      )}
      <div className="flex gap-2">
        {error ? null : (
          <button
            type="button"
            className="btn btn-primary flex-1"
            disabled={!isLive}
            onClick={() => void take()}
          >{t("Take photo")}</button>
        )}
        <button type="button" className="btn btn-secondary" onClick={onClose}>{t("Close camera")}</button>
      </div>
    </div>
  );
}
