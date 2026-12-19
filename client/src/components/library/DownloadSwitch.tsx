/* From Uiverse.io by nazar-gavrylyk - https://uiverse.io/nazar-gavrylyk/evil-dragon-24
   MIT License, Copyright (c) nazar-gavrylyk (Nazar) */

import { useEffect, useId, useRef, useState } from "react";
import "./DownloadSwitch.css";

type Phase = "idle" | "working" | "done";

export function DownloadSwitch({
  disabled,
  onDownload,
  onOpen,
}: {
  disabled?: boolean;
  onDownload: () => Promise<boolean>;
  onOpen: () => void;
}) {
  const id = useId();
  const [phase, setPhase] = useState<Phase>("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const start = async () => {
    if (disabled || phase === "working") return;
    if (phase === "done") {
      onOpen();
      return;
    }
    setPhase("working");
    const [started] = await Promise.all([
      onDownload().catch(() => false),
      new Promise<void>((resolve) => {
        timer.current = setTimeout(resolve, 3900);
      }),
    ]);
    if (!started) {
      setPhase("idle");
      return;
    }
    setPhase("done");
  };

  return (
    <div className="fm-download-switch">
      <label className="fm-download-switch__label" aria-disabled={disabled || phase === "working"}>
        <input
          id={id}
          type="checkbox"
          className="fm-download-switch__input"
          checked={phase !== "idle"}
          disabled={disabled || phase === "working"}
          onChange={() => { void start(); }}
        />
        <span className="fm-download-switch__circle">
          <svg
            className="fm-download-switch__icon"
            aria-hidden="true"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
          >
            <path
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.5"
              d="M12 19V5m0 14-4-4m4 4 4-4"
            />
          </svg>
          <div className="fm-download-switch__square" />
        </span>
        <p className="fm-download-switch__title">Download</p>
        <p className="fm-download-switch__title">Open</p>
      </label>
    </div>
  );
}
