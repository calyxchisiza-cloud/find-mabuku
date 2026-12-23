import { GlobalWorkerOptions, getDocument, type PDFDocumentProxy } from "pdfjs-dist";
import workerSrc from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { ChevronDown, ChevronLeft, ChevronRight, ExternalLink, List, Loader2, X, ZoomIn, ZoomOut } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { getDeviceId } from "@/lib/device";

const PDF_RANGE_CHUNK_BYTES = 2 * 1024 * 1024;

GlobalWorkerOptions.workerSrc = workerSrc;

const A4_RATIO = 1.4142;
const BATCH_SIZE = 4;
const THUMB_WIDTH = 88;

type ScrollPdfViewerProps = {
  src: string;
  title: string;
  initialPage?: number;
  onProgress?: (page: number, totalPages: number) => void;
  sourceUrl?: string | null;
};

function PageRail({ pdf, ratio, pageNumber, onPick }: { pdf: PDFDocumentProxy; ratio: number; pageNumber: number; onPick: (page: number) => void }) {
  const listRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const thumbRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const rendered = useRef(new Set<number>());

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const page = Number((entry.target as HTMLElement).dataset.page);
          const host = thumbRefs.current[page - 1];
          if (!page || !host) continue;
          if (!entry.isIntersecting) {
            if (rendered.current.delete(page)) {
              host.replaceChildren();
              const label = document.createElement("span");
              label.className = "pdf-rail-number";
              label.textContent = String(page);
              host.appendChild(label);
            }
            continue;
          }
          if (rendered.current.has(page)) continue;
          rendered.current.add(page);
          void pdf
            .getPage(page)
            .then(async (proxy) => {
              const base = proxy.getViewport({ scale: 1 });
              const viewport = proxy.getViewport({ scale: THUMB_WIDTH / base.width });
              const canvas = document.createElement("canvas");
              canvas.width = Math.floor(viewport.width);
              canvas.height = Math.floor(viewport.height);
              canvas.style.width = "100%";
              canvas.style.height = "auto";
              canvas.style.display = "block";
              const context = canvas.getContext("2d");
              if (!context) return;
              await proxy.render({ canvas, canvasContext: context, viewport }).promise;
              if (thumbRefs.current[page - 1] === host) host.replaceChildren(canvas);
            })
            .catch(() => rendered.current.delete(page));
        }
      },
      { rootMargin: "320px 0px" },
    );
    itemRefs.current.forEach((node) => {
      if (node) observer.observe(node);
    });
    return () => observer.disconnect();
  }, [pdf]);

  useEffect(() => {
    const list = listRef.current;
    const item = itemRefs.current[pageNumber - 1];
    if (!list || !item) return;
    const listRect = list.getBoundingClientRect();
    const itemRect = item.getBoundingClientRect();
    if (itemRect.top < listRect.top) list.scrollTop += itemRect.top - listRect.top - 8;
    else if (itemRect.bottom > listRect.bottom) list.scrollTop += itemRect.bottom - listRect.bottom + 8;
  }, [pageNumber]);

  return (
    <div ref={listRef} className="pdf-rail-list">
      {Array.from({ length: pdf.numPages }).map((_, index) => {
        const page = index + 1;
        const active = page === pageNumber;
        return (
          <button
            key={page}
            type="button"
            data-page={page}
            ref={(element) => {
              itemRefs.current[index] = element;
            }}
            onClick={() => onPick(page)}
            className={`pdf-rail-item${active ? " is-active" : ""}`}
            aria-label={`Go to page ${page}`}
            aria-current={active ? "page" : undefined}
          >
            <span
              ref={(element) => {
                thumbRefs.current[index] = element;
              }}
              className="pdf-rail-thumb"
              style={{ aspectRatio: `1 / ${ratio}` }}
            >
              <span className="pdf-rail-number">{page}</span>
            </span>
            <span className="pdf-rail-label">{page}</span>
          </button>
        );
      })}
    </div>
  );
}

export function ScrollPdfViewer({ src, title, initialPage, onProgress, sourceUrl }: ScrollPdfViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const pageInputRef = useRef<HTMLInputElement>(null);
  const pageRefs = useRef<(HTMLDivElement | null)[]>([]);
  const renderedRef = useRef(new Set<number>());
  const activeRef = useRef(new Set<number>());
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [width, setWidth] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [pageRatio, setPageRatio] = useState(A4_RATIO);
  const [pageNumber, setPageNumber] = useState(Math.max(1, initialPage ?? 1));
  const [pageInput, setPageInput] = useState(String(Math.max(1, initialPage ?? 1)));
  const [visibleCount, setVisibleCount] = useState(BATCH_SIZE);
  const [loading, setLoading] = useState(true);
  const [rendering, setRendering] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [railOpen, setRailOpen] = useState(false);
  const [jump, setJump] = useState<{ page: number; smooth: boolean } | null>(null);

  useEffect(() => {
    let cancelled = false;
    let task: ReturnType<typeof getDocument> | null = null;
    setPdf(null);
    setLoading(true);
    setError(null);
    setRendering(0);
    setVisibleCount(BATCH_SIZE);
    renderedRef.current.clear();
    activeRef.current.clear();
    pageRefs.current = [];

    const open = async () => {
      const deviceId = getDeviceId();
      const deviceHeader: Record<string, string> = deviceId ? { "x-device-id": deviceId } : {};
      // The endpoint answers with JSON when the file can't be served (storage
      // cap, missing record). Probe it first so the reader can show that
      // message instead of a pdf.js parse failure.
      try {
        const probe = await fetch(src, { headers: { Range: "bytes=0-3", ...deviceHeader } });
        const type = (probe.headers.get("content-type") ?? "").toLowerCase();
        if (!probe.ok || !type.includes("pdf")) {
          const detail = (await probe.json().catch(() => null)) as { error?: string } | null;
          if (cancelled) return;
          setError(detail?.error ?? "This document could not be opened in the browser. You can still download it.");
          setLoading(false);
          return;
        }
      } catch {
        if (cancelled) return;
        setError("The document could not be loaded. Check your connection, then try again.");
        setLoading(false);
        return;
      }
      if (cancelled) return;

      // Each byte-range request is one paid read on the storage bucket (Backblaze
      // allows 2,500 a day free). PDF.js defaults to 64 KB pieces and then pulls
      // the whole file in the background, about 400 reads for a 25 MB book.
      // Large pieces fetched only for the pages being read cut that to a few.
      task = getDocument({
        url: src,
        httpHeaders: deviceHeader,
        rangeChunkSize: PDF_RANGE_CHUNK_BYTES,
        disableAutoFetch: true,
        disableStream: true,
      });
      try {
        const document = await task.promise;
        if (cancelled) return;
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
        setVisibleCount(Math.max(BATCH_SIZE, Math.min(start, document.numPages)));
        setLoading(false);
        setJump(start > 1 ? { page: start, smooth: false } : null);
      } catch (loadError) {
        if (cancelled) return;
        console.error("[ScrollPdfViewer] load failed:", loadError);
        setError("This document could not be opened in the browser. You can still download it.");
        setLoading(false);
      }
    };
    void open();

    return () => {
      cancelled = true;
      if (task) void task.destroy();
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
      setRendering((count) => count + 1);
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
      } finally {
        setRendering((count) => Math.max(0, count - 1));
      }
    },
    [pdf, width, zoom, title],
  );

  useEffect(() => {
    if (!pdf) return;
    pageRefs.current.length = pdf.numPages;
    pageRefs.current.forEach((node, index) => {
      if (node && renderedRef.current.has(index + 1)) {
        node.replaceChildren();
        node.style.aspectRatio = `1 / ${pageRatio}`;
      }
    });
    renderedRef.current.clear();
  }, [pdf, renderPage, pageRatio]);

  useEffect(() => {
    if (!pdf) return;
    pageRefs.current.length = pdf.numPages;
    const nodes = pageRefs.current;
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
    for (const node of nodes.slice(0, visibleCount)) if (node) pageObserver.observe(node);
    return () => pageObserver.disconnect();
  }, [pdf, renderPage, pageRatio, visibleCount]);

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
    pageRefs.current.slice(0, visibleCount).forEach((node) => node && pageObserver.observe(node));
    return () => pageObserver.disconnect();
  }, [pdf, visibleCount]);

  useEffect(() => {
    if (!pdf || !jump) return;
    const node = pageRefs.current[jump.page - 1];
    if (!node) return;
    const frame = window.requestAnimationFrame(() => {
      node.scrollIntoView({ block: "start", behavior: jump.smooth ? "smooth" : "auto" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [jump, pdf, visibleCount]);

  const goToPage = useCallback(
    (next: number, smooth = true) => {
      if (!pdf) return;
      const target = Math.min(Math.max(1, next), pdf.numPages);
      setPageNumber(target);
      setPageInput(String(target));
      setVisibleCount((count) => Math.min(pdf.numPages, Math.max(count, target)));
      setJump({ page: target, smooth });
    },
    [pdf],
  );

  const readMore = () => {
    if (!pdf || visibleCount >= pdf.numPages) return;
    const firstNew = visibleCount + 1;
    setVisibleCount(Math.min(pdf.numPages, visibleCount + BATCH_SIZE));
    setJump({ page: firstNew, smooth: true });
  };

  const commitPageInput = () => {
    const parsed = Number.parseInt(pageInput, 10);
    if (Number.isFinite(parsed)) goToPage(parsed, false);
    else setPageInput(String(pageNumber));
  };

  const remaining = pdf ? Math.min(BATCH_SIZE, pdf.numPages - visibleCount) : 0;
  const busy = loading || rendering > 0;

  return (
    <div className="scroll-pdf" aria-label={`${title} document viewer`} aria-busy={loading}>
      <div className="pdf-toolbar">
        <div className="flex min-w-0 items-center gap-1">
          <Button variant="ghost" size="icon-sm" onClick={() => goToPage(pageNumber - 1)} disabled={!pdf || pageNumber <= 1} aria-label="Previous page"><ChevronLeft size={16} /></Button>
          <span className="flex items-center gap-1 text-xs font-semibold text-ink">
            <input ref={pageInputRef} value={pageInput} onChange={(event) => setPageInput(event.target.value.replace(/[^0-9]/g, ""))} onBlur={commitPageInput} onKeyDown={(event) => { if (event.key === "Enter") commitPageInput(); }} aria-label="Page number" className="pdf-page-input" inputMode="numeric" />
            <span className="text-muted">of {pdf?.numPages ?? "…"}</span>
          </span>
          <Button variant="ghost" size="icon-sm" onClick={() => goToPage(pageNumber + 1)} disabled={!pdf || pageNumber >= (pdf?.numPages ?? 1)} aria-label="Next page"><ChevronRight size={16} /></Button>
          <Button variant="ghost" size="sm" onClick={commitPageInput} disabled={!pdf} className="hidden px-2 text-[11px] sm:inline-flex">Go</Button>
          <Button variant="ghost" size="sm" onClick={() => setRailOpen(true)} disabled={!pdf} className="gap-1 px-2 text-[11px] lg:hidden" aria-label="Show every page"><List size={14} /> Pages</Button>
        </div>
        <div className="ml-auto flex items-center gap-1">
          <span className="hidden text-[11px] font-semibold uppercase tracking-[.12em] text-muted sm:inline">{loading ? "Opening…" : rendering > 0 ? "Painting pages…" : "Scroll to read"}</span>
          <Button variant="ghost" size="icon-sm" onClick={() => setZoom((value) => Math.max(0.6, Number((value - 0.15).toFixed(2))))} disabled={!pdf || zoom <= 0.6} aria-label="Zoom out"><ZoomOut size={16} /></Button>
          <span className="w-10 text-center text-xs font-semibold text-muted sm:w-11">{Math.round(zoom * 100)}%</span>
          <Button variant="ghost" size="icon-sm" onClick={() => setZoom((value) => Math.min(2.5, Number((value + 0.15).toFixed(2))))} disabled={!pdf || zoom >= 2.5} aria-label="Zoom in"><ZoomIn size={16} /></Button>
        </div>
      </div>
      {busy && <div className="pdf-progress" aria-hidden="true"><span className="pdf-progress-bar" /></div>}

      <div className="pdf-layout">
        {pdf && (
          <aside className="pdf-rail" aria-label="All pages">
            <p className="pdf-rail-title"><span>Pages</span><span>{pageNumber}/{pdf.numPages}</span></p>
            <PageRail pdf={pdf} ratio={pageRatio} pageNumber={pageNumber} onPick={(page) => goToPage(page)} />
          </aside>
        )}

        <div ref={containerRef} className="scroll-pdf-pages">
          {loading && <div className="pdf-stage min-h-[50vh]"><Loader2 size={26} className="animate-spin text-muted" /><p className="mt-3 text-sm text-muted">Loading document…</p></div>}
          {error && (
            <div className="pdf-stage min-h-[40vh]">
              <p className="max-w-sm text-center text-sm font-semibold text-ink">{error}</p>
              {sourceUrl ? (
                <Button asChild variant="outline" size="sm" className="mt-4">
                  <a href={sourceUrl} target="_blank" rel="noreferrer"><ExternalLink size={15} /> Read on the publisher's site</a>
                </Button>
              ) : null}
            </div>
          )}
          {pdf &&
            Array.from({ length: visibleCount }).map((_, index) => (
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
          {pdf && visibleCount < pdf.numPages && (
            <div className="scroll-pdf-more">
              <p className="text-xs font-semibold text-muted">Pages 1–{visibleCount} of {pdf.numPages} are open</p>
              <Button size="sm" onClick={readMore} className="bg-ink text-white hover:bg-ink/90">
                <ChevronDown size={15} /> Read more — {remaining} more page{remaining === 1 ? "" : "s"}
              </Button>
              <p className="text-[11px] text-muted">Or jump to any page with the box above.</p>
            </div>
          )}
          {pdf && visibleCount >= pdf.numPages && (
            <div className="scroll-pdf-more">
              <p className="text-xs font-semibold text-muted">You have reached the end · {pdf.numPages} pages</p>
              <Button size="sm" variant="outline" onClick={() => goToPage(1, false)}>Back to page 1</Button>
            </div>
          )}
        </div>
      </div>

      {railOpen && pdf && (
        <>
          <div className="pdf-sheet-backdrop lg:hidden" onClick={() => setRailOpen(false)} aria-hidden="true" />
          <div className="pdf-sheet lg:hidden" role="dialog" aria-modal="true" aria-label="Every page in this book">
            <div className="pdf-sheet-head">
              <p className="text-sm font-semibold text-ink">Pages · {pdf.numPages}</p>
              <Button variant="ghost" size="icon-sm" onClick={() => setRailOpen(false)} aria-label="Close pages"><X size={16} /></Button>
            </div>
            <PageRail pdf={pdf} ratio={pageRatio} pageNumber={pageNumber} onPick={(page) => { setRailOpen(false); goToPage(page); }} />
          </div>
        </>
      )}
    </div>
  );
}
