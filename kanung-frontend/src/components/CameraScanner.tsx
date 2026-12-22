import { useEffect, useRef, useState } from "react";
import { useT } from "../i18n/index.tsx";
import { Button } from "./ui.tsx";

export interface ScanResult {
  ok: boolean;
  text: string;
}

/**
 * The back camera, reading Code 128 labels until closed. `onCode` gets each new code once: the same label is not passed
 * again until it has been out of view for 1.5 s, so one scan never adds an item twice.
 */
export function CameraScanner({ onCode, onClose }: { onCode: (code: string) => Promise<ScanResult>; onClose: () => void }) {
  const { t } = useT();
  const videoRef = useRef<HTMLVideoElement>(null);
  const onCodeRef = useRef(onCode);
  onCodeRef.current = onCode;
  const [state, setState] = useState<"starting" | "ready" | "error">("starting");
  const [problem, setProblem] = useState("");
  const [last, setLast] = useState<(ScanResult & { ms: number }) | null>(null);

  useEffect(() => {
    let stopped = false;
    let stream: MediaStream | null = null;
    const seen = { code: "", at: 0 };
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error(), { name: "Insecure" });
        // Loaded only now, so Point of sale opens fast; the wasm comes from this site, not a CDN.
        const [{ BarcodeDetector, prepareZXingModule }, { default: wasmUrl }] = await Promise.all([
          import("barcode-detector/ponyfill"),
          import("zxing-wasm/reader/zxing_reader.wasm?url"),
        ]);
        prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => (path.endsWith(".wasm") ? wasmUrl : prefix + path) }, fireImmediately: true });
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } } });
        const video = videoRef.current;
        if (stopped || !video) return;
        video.srcObject = stream;
        await video.play();
        const detector = new BarcodeDetector({ formats: ["code_128"] });
        setState("ready");
        while (!stopped) {
          const frameAt = performance.now();
          const code = video.readyState >= 2 ? (await detector.detect(video))[0]?.rawValue : undefined;
          const now = performance.now();
          if (code && code === seen.code && now - seen.at < 1500) seen.at = now; // still the same label in view
          else if (code) {
            seen.code = code;
            seen.at = now;
            const result = await onCodeRef.current(code);
            if (!stopped) setLast({ ...result, ms: performance.now() - frameAt });
          }
          await new Promise((resolve) => setTimeout(resolve, 40));
        }
      } catch (err) {
        if (stopped) return;
        console.error("Camera scanner:", err);
        const name = err instanceof Error ? err.name : "";
        setProblem(
          name === "NotAllowedError"
            ? t("The camera was not allowed. Allow it for this site in the browser settings, then try again.")
            : name === "NotFoundError" || name === "OverconstrainedError"
              ? t("No camera was found on this device.")
              : name === "Insecure"
                ? t("This browser cannot open the camera here. Use the shop's https address in Chrome or Safari.")
                : t("The camera could not start. Close other apps that use it and try again."),
        );
        setState("error");
      } finally {
        if (stopped) stream?.getTracks().forEach((track) => track.stop());
      }
    })();
    return () => {
      stopped = true;
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [t]);

  return (
    <div className="mt-4 rounded-xl border border-shop-line bg-white p-3">
      <div className="relative overflow-hidden rounded-lg bg-black">
        <video ref={videoRef} muted playsInline aria-label={t("Camera")} className="block max-h-[50vh] w-full object-cover" />
        {state === "ready" && <div aria-hidden="true" className="pointer-events-none absolute inset-x-6 top-1/2 h-px bg-white/70" />}
        {state === "starting" && <p className="absolute inset-0 grid place-items-center text-sm text-white/80">{t("Starting the camera…")}</p>}
      </div>
      <div id="scan-status" aria-live="polite" className="mt-3 min-h-10 text-sm">
        {state === "error" ? (
          <p className="text-red-700">{problem}</p>
        ) : last ? (
          <p className={last.ok ? "text-shop-ink" : "text-red-700"}>
            {last.text} <span className="text-xs tabular-nums text-shop-muted">{(last.ms / 1000).toFixed(1)} s</span>
          </p>
        ) : (
          state === "ready" && <p className="text-shop-muted">{t("Hold a label's barcode on the line.")}</p>
        )}
      </div>
      <Button type="button" variant="secondary" size="sm" onClick={onClose} className="mt-1">
        {t("Close camera")}
      </Button>
    </div>
  );
}
