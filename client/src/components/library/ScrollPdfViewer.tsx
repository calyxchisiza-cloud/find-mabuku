import { GlobalWorkerOptions, getDocument, type PDFDocumentProxy } from "pdfjs-dist";
import workerSrc from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { ChevronLeft, ChevronRight, ExternalLink, Loader2, ZoomIn, ZoomOut } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

GlobalWorkerOptions.workerSrc = workerSrc;

const A4_RATIO = 1.4142;

export function ScrollPdfViewer({ src, title, initialPage, onProgress, sourceUrl }: { src: string; title: string; initialPage?: number; onProgress?: (page: number, totalPages: number) => void; sourceUrl?: string | null }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const pageInputRef = useRef<HTMLInputElement>(null);
  const pageRefs = useRef<(HTMLDivElement | null)[]>([]);
  const renderedRef = useRef(new Set<number>());
  const activeRef = useRef(new Set<number>());
  const pendingJump = useRef<number | null>(initialPage && initialPage > 1 ? initialPage : null);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [width, setWidth] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [pageRatio, setPageRatio] = useState(A4_RATIO);
  const [pageNumber, setPageNumber] = useState(Math.max(1, initialPage ?? 1));
  const [pageInput, setPageInput] = useState(String(Math.max(1, initialPage ?? 1)));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setPdf(null);
    setLoading(true);
    setError(null);
    renderedRef.current.clear();
    activeRef.current.clear();
    pageRefs.current = [];
    const task = getDocument({ url: src });
    task.promise
      .then(async (document) => {
        if (cancelled) {
          void task.destroy();
          return;
        }
        let ratio = A4_RATIO;
        try {
          const first = await document.getPage(1);
          const base = first.getViewport({ scale: 1 });
          if (base.width > 0 && base.height > 0) ratio = base.height / base.width;
        } catch {
          // Keep the A4 fallback for placeholders.
        }
        if (cancelled) return;
        const start = initialPage && initialPage > 1 ? Math.min(initialPage, document.numPages) : 1;
        setPageRatio(ratio);
        setPdf(document);
        setPageNumber(start);
        setPageInput(String(start));
        pendingJump.current = start > 1 ? start : null;
        setLoading(false);
      })
      .catch((loadError: unknown) => {
        if (cancelled) return;
        console.error("[ScrollPdfViewer] load failed:", loadError);
        setError("This document could not be opened in the browser. You can still download it.");
        setLoading(false);
      });
    return () => {
      cancelled = true;
      void task.destroy();
    };
    // initialPage applies only when a document is first opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  useEffect(() => {
    const element = containerRef.current;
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
    if (!pdf || !onProgress) return;
    onProgress(Math.min(pageNumber, pdf.numPages), pdf.numPages);
  }, [pdf, pageNumber, onProgress]);

  useEffect(() => {
    if (document.activeElement !== pageInputRef.current) setPageInput(String(pageNumber));
  }, [pageNumber]);

  const renderPage = useCallback(
    async (target: number) => {
      if (!pdf || renderedRef.current.has(target)) return;
      const node = pageRefs.current[target - 1];
      if (!node || !activeRef.current.has(target)) return;
      renderedRef.current.add(target);
      try {
        const page = await pdf.getPage(target);
        if (!activeRef.current.has(target) || !node.isConnected) {
          renderedRef.current.delete(target);
          return;
        }
        const base = page.getViewport({ scale: 1 });
        const available = Math.max(260, node.clientWidth || width);
        const scale = Math.max(0.15, (available / base.width) * zoom);
        const viewport = page.getViewport({ scale });
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        const canvas = document.createElement("canvas");
        canvas.width = Math.floor(viewport.width * ratio);
        canvas.height = Math.floor(viewport.height * ratio);
        canvas.style.width = "100%";
        canvas.style.height = "auto";
        canvas.style.display = "block";
        canvas.setAttribute("role", "img");
        canvas.setAttribute("aria-label", `${title} page ${target}`);
        const context = canvas.getContext("2d");
        if (!context) return;
        await page.render({
          canvas,
          canvasContext: context,
          viewport,
          transform: ratio !== 1 ? [ratio, 0, 0, ratio, 0, 0] : undefined,
        }).promise;
        if (!activeRef.current.has(target)) {
          renderedRef.current.delete(target);
          return;
        }
        node.style.aspectRatio = "auto";
        node.replaceChildren(canvas);
      } catch {
        // Superseded renders reject with RenderingCancelledException; keep the placeholder.
        renderedRef.current.delete(target);
      }
    },
    [pdf, width, zoom, title],
  );

  useEffect(() => {
    if (!pdf) return;
    pageRefs.current.length = pdf.numPages;
    const nodes = pageRefs.current;
    renderedRef.current.forEach((target) => {
      const node = nodes[target - 1];
      if (node) {
        node.replaceChildren();
        node.style.aspectRatio = `1 / ${pageRatio}`;
      }
    });
    renderedRef.current.clear();

    const pageObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const target = Number((entry.target as HTMLElement).dataset.page);
          if (!target) continue;
          if (entry.isIntersecting) {
            activeRef.current.add(target);
            void renderPage(target);
          } else {
            activeRef.current.delete(target);
            if (renderedRef.current.delete(target)) {
              const node = nodes[target - 1];
              if (node) {
                node.replaceChildren();
                node.style.aspectRatio = `1 / ${pageRatio}`;
              }
            }
          }
        }
      },
      { rootMargin: "900px 0px" },
    );
    for (const node of nodes) if (node) pageObserver.observe(node);
    return () => pageObserver.disconnect();
  }, [pdf, renderPage, pageRatio]);

  useEffect(() => {
    if (!pdf) return;
    const pageObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const target = Number((entry.target as HTMLElement).dataset.page);
          if (target) setPageNumber((previous) => (previous === target ? previous : target));
        }
      },
      { rootMargin: "-45% 0px -50% 0px", threshold: 0 },
    );
    pageRefs.current.forEach((node) => node && pageObserver.observe(node));
    return () => pageObserver.disconnect();
  }, [pdf]);

  useEffect(() => {
    if (!pdf || !width || !pendingJump.current) return;
    const target = Math.min(pendingJump.current, pdf.numPages);
    pendingJump.current = null;
    const frame = window.requestAnimationFrame(() => {
      pageRefs.current[target - 1]?.scrollIntoView({ block: "start" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [pdf, width]);

  const goToPage = (next: number) => {
    if (!pdf) return;
    const target = Math.min(Math.max(1, next), pdf.numPages);
    setPageNumber(target);
    setPageInput(String(target));
    pageRefs.current[target - 1]?.scrollIntoView({ block: "start", behavior: "smooth" });
  };

  const commitPageInput = () => {
    const parsed = Number.parseInt(pageInput, 10);
    if (Number.isFinite(parsed)) goToPage(parsed);
    else setPageInput(String(pageNumber));
  };

  return (
    <div className="scroll-pdf" aria-label={`${title} document viewer`}>
      <div className="pdf-toolbar">
        <div className="flex items-center gap-1.5">
          <Button variant="ghost" size="icon-sm" onClick={() => goToPage(pageNumber - 1)} disabled={!pdf || pageNumber <= 1} aria-label="Previous page"><ChevronLeft size={16} /></Button>
          <span className="flex items-center gap-1 text-xs font-semibold text-ink">
            <input ref={pageInputRef} value={pageInput} onChange={(event) => setPageInput(event.target.value.replace(/[^0-9]/g, ""))} onBlur={commitPageInput} onKeyDown={(event) => { if (event.key === "Enter") commitPageInput(); }} aria-label="Page number" className="pdf-page-input" inputMode="numeric" />
            <span className="text-muted">of {pdf?.numPages ?? "…"}</span>
          </span>
          <Button variant="ghost" size="icon-sm" onClick={() => goToPage(pageNumber + 1)} disabled={!pdf || pageNumber >= (pdf?.numPages ?? 1)} aria-label="Next page"><ChevronRight size={16} /></Button>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="hidden text-[11px] font-semibold uppercase tracking-[.12em] text-muted sm:inline">Scroll to read</span>
          <Button variant="ghost" size="icon-sm" onClick={() => setZoom((value) => Math.max(0.6, Number((value - 0.15).toFixed(2))))} disabled={!pdf || zoom <= 0.6} aria-label="Zoom out"><ZoomOut size={16} /></Button>
          <span className="w-11 text-center text-xs font-semibold text-muted">{Math.round(zoom * 100)}%</span>
          <Button variant="ghost" size="icon-sm" onClick={() => setZoom((value) => Math.min(2.5, Number((value + 0.15).toFixed(2))))} disabled={!pdf || zoom >= 2.5} aria-label="Zoom in"><ZoomIn size={16} /></Button>
        </div>
      </div>
      <div ref={containerRef} className="scroll-pdf-pages">
        {loading && <div className="pdf-stage min-h-[50vh]"><Loader2 size={26} className="animate-spin text-muted" /><p className="mt-3 text-sm text-muted">Loading document…</p></div>}
        {error && (
          <div className="pdf-stage min-h-[40vh]">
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
        {pdf &&
          Array.from({ length: pdf.numPages }).map((_, index) => (
            <div
              key={index}
              data-page={index + 1}
              ref={(element) => {
                pageRefs.current[index] = element;
              }}
              className="scroll-pdf-page"
              style={{ aspectRatio: `1 / ${pageRatio}` }}
            >
              <span className="scroll-pdf-page-number" aria-hidden="true">{index + 1}</span>
            </div>
          ))}
      </div>
    </div>
  );
}
