import { GlobalWorkerOptions, getDocument, type PDFDocumentProxy } from "pdfjs-dist";
import workerSrc from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { ChevronLeft, ChevronRight, ExternalLink, Loader2, ZoomIn, ZoomOut } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

GlobalWorkerOptions.workerSrc = workerSrc;

export function PdfViewer({ src, title, initialPage, onProgress, sourceUrl }: { src: string; title: string; initialPage?: number; onProgress?: (page: number, totalPages: number) => void; sourceUrl?: string | null }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const renderTaskRef = useRef<{ cancel: () => void } | null>(null);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [pageInput, setPageInput] = useState("1");
  const [zoom, setZoom] = useState(1);
  const [width, setWidth] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setPdf(null);
    setLoading(true);
    setError(null);
    const task = getDocument({ url: src });
    task.promise.then((document) => {
      if (cancelled) { void task.destroy(); return; }
      const start = initialPage && initialPage > 1 ? Math.min(initialPage, document.numPages) : 1;
      setPdf(document);
      setPageNumber(start);
      setPageInput(String(start));
      setLoading(false);
    }).catch((loadError: unknown) => {
      if (cancelled) return;
      console.error("[PdfViewer] load failed:", loadError);
      setError("This document could not be opened in the browser. You can still download it.");
      setLoading(false);
    });
    return () => {
      cancelled = true;
      renderTaskRef.current?.cancel();
      void task.destroy();
    };
    // initialPage applies only when a document is first opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  useEffect(() => {
    if (!pdf || !onProgress) return;
    onProgress(pageNumber, pdf.numPages);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pdf, pageNumber]);

  useEffect(() => {
    const element = wrapRef.current;
    if (!element) return;
    const observer = new ResizeObserver((entries) => {
      const next = entries[0]?.contentRect.width ?? 0;
      setWidth(Math.floor(next));
    });
    observer.observe(element);
    setWidth(Math.floor(element.clientWidth));
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!pdf || !width) return;
    let cancelled = false;
    const render = async () => {
      const page = await pdf.getPage(Math.min(pageNumber, pdf.numPages));
      if (cancelled || !canvasRef.current) return;
      renderTaskRef.current?.cancel();
      const base = page.getViewport({ scale: 1 });
      const fit = (width - 32) / base.width;
      const scale = Math.max(0.15, fit * zoom);
      const viewport = page.getViewport({ scale });
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const canvas = canvasRef.current;
      canvas.width = Math.floor(viewport.width * ratio);
      canvas.height = Math.floor(viewport.height * ratio);
      canvas.style.width = `${Math.floor(viewport.width)}px`;
      canvas.style.height = `${Math.floor(viewport.height)}px`;
      const context = canvas.getContext("2d");
      if (!context) return;
      const task = page.render({
        canvas,
        canvasContext: context,
        viewport,
        transform: ratio !== 1 ? [ratio, 0, 0, ratio, 0, 0] : undefined,
      });
      renderTaskRef.current = task;
      try {
        await task.promise;
      } catch {
        // Superseded renders reject with RenderingCancelledException.
      }
    };
    void render();
    return () => {
      cancelled = true;
    };
  }, [pdf, pageNumber, zoom, width]);

  const goToPage = (next: number) => {
    if (!pdf) return;
    const target = Math.min(Math.max(1, next), pdf.numPages);
    setPageNumber(target);
    setPageInput(String(target));
  };

  const commitPageInput = () => {
    const parsed = Number.parseInt(pageInput, 10);
    if (Number.isFinite(parsed)) goToPage(parsed);
    else setPageInput(String(pageNumber));
  };

  return (
    <div className="pdf-viewer mt-5" aria-label={`${title} document viewer`}>
      <div className="pdf-toolbar">
        <div className="flex items-center gap-1.5">
          <Button variant="ghost" size="icon-sm" onClick={() => goToPage(pageNumber - 1)} disabled={!pdf || pageNumber <= 1} aria-label="Previous page"><ChevronLeft size={16} /></Button>
          <span className="flex items-center gap-1 text-xs font-semibold text-ink">
            <input value={pageInput} onChange={(event) => setPageInput(event.target.value.replace(/[^0-9]/g, ""))} onBlur={commitPageInput} onKeyDown={(event) => { if (event.key === "Enter") commitPageInput(); }} aria-label="Page number" className="pdf-page-input" inputMode="numeric" />
            <span className="text-muted">of {pdf?.numPages ?? "…"}</span>
          </span>
          <Button variant="ghost" size="icon-sm" onClick={() => goToPage(pageNumber + 1)} disabled={!pdf || pageNumber >= (pdf?.numPages ?? 1)} aria-label="Next page"><ChevronRight size={16} /></Button>
        </div>
        <div className="flex items-center gap-1.5">
          <Button variant="ghost" size="icon-sm" onClick={() => setZoom((value) => Math.max(0.6, Number((value - 0.15).toFixed(2))))} disabled={!pdf || zoom <= 0.6} aria-label="Zoom out"><ZoomOut size={16} /></Button>
          <span className="w-11 text-center text-xs font-semibold text-muted">{Math.round(zoom * 100)}%</span>
          <Button variant="ghost" size="icon-sm" onClick={() => setZoom((value) => Math.min(2.5, Number((value + 0.15).toFixed(2))))} disabled={!pdf || zoom >= 2.5} aria-label="Zoom in"><ZoomIn size={16} /></Button>
        </div>
      </div>
      <div ref={wrapRef} className="pdf-canvas-wrap">
        {loading && <div className="pdf-stage"><Loader2 size={26} className="animate-spin text-muted" /><p className="mt-3 text-sm text-muted">Loading document…</p></div>}
        {error && (
          <div className="pdf-stage">
            <p className="max-w-sm text-center text-sm font-semibold text-ink">{error}</p>
            {sourceUrl ? (
              <>
                <iframe src={src} title={title} className="mt-4 h-[70vh] w-full rounded-xl border border-border bg-white" />
                <Button asChild variant="outline" size="sm" className="mt-3">
                  <a href={sourceUrl} target="_blank" rel="noreferrer"><ExternalLink size={15} /> Read on the publisher's site</a>
                </Button>
              </>
            ) : null}
          </div>
        )}
        <canvas ref={canvasRef} className={`mx-auto block bg-white shadow-sm ${loading || error ? "hidden" : ""}`} />
      </div>
    </div>
  );
}
