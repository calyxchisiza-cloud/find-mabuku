// Android WebView cannot display PDFs natively, so the reading room renders the
// pages with PDF.js inside the WebView. Two modes:
//  - online: pdf.js comes from the CDN and fetches the signed storage URL.
//  - offline: the viewer, pdf.js and its worker are written once to app storage;
//    the page reads the saved PDF from disk over file:// and takes its name from
//    the URL hash, so no book-sized HTML has to be built or loaded.
// Both modes render lazily and release off-screen canvases, because a 200-page
// book kept as live canvases exhausts Android WebView memory and kills the app.

const PAGE_STYLE = `
  html, body { margin: 0; padding: 0; background: #FAF7F0; }
  #status { padding: 32px 24px; text-align: center; color: #6B756B; font: 14px/1.5 -apple-system, "Segoe UI", Roboto, sans-serif; }
  #pages { padding: 10px; }
  .slot { margin: 0 auto 12px; max-width: 900px; }
  .page { display: block; width: 100%; height: auto; margin: 0 auto; background: #fff; border-radius: 4px; box-shadow: 0 1px 6px rgba(28, 42, 33, 0.16); }
`;

function renderScript(loader: string): string {
  return `<script>
(function () {
  var statusEl = document.getElementById("status");
  var pagesEl = document.getElementById("pages");

  function send(payload) {
    if (window.ReactNativeWebView) {
      window.ReactNativeWebView.postMessage(JSON.stringify(payload));
    }
  }
  function fail(message) {
    statusEl.style.display = "block";
    statusEl.textContent = message;
    send({ type: "error", message: message });
  }

  try {
${loader}

    openPdf().then(function (pdf) {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var maxWidth = Math.min(window.innerWidth, 900) - 20;
      var slots = [];
      var queue = [];
      var running = false;
      var firstDone = false;

      function releaseSlot(slot) {
        var canvas = slot.__canvas;
        if (!canvas) return;
        canvas.width = 0;
        canvas.height = 0;
        slot.removeChild(canvas);
        slot.__canvas = null;
        slot.setAttribute("data-state", "idle");
      }

      function renderSlot(slot) {
        var n = parseInt(slot.getAttribute("data-page"), 10);
        slot.setAttribute("data-state", "render");
        return pdf.getPage(n).then(function (page) {
          var base = page.getViewport({ scale: 1 });
          var cssWidth = Math.min(maxWidth, base.width * 1.6);
          var cssHeight = Math.round((cssWidth * base.height) / base.width);
          var ratio = cssWidth / base.width;
          // Oversized pages get a smaller backing store: a single canvas must
          // stay well under what Android WebView will hand out.
          var scaleDpr = dpr;
          var pixels = cssWidth * cssHeight * dpr * dpr;
          if (pixels > 6000000) scaleDpr = dpr * Math.sqrt(6000000 / pixels);
          var viewport = page.getViewport({ scale: ratio * scaleDpr });
          var canvas = document.createElement("canvas");
          canvas.className = "page";
          canvas.width = Math.round(viewport.width);
          canvas.height = Math.round(viewport.height);
          canvas.style.width = Math.round(cssWidth) + "px";
          canvas.style.height = cssHeight + "px";
          slot.style.height = cssHeight + "px";
          slot.appendChild(canvas);
          return page
            .render({ canvasContext: canvas.getContext("2d"), viewport: viewport })
            .promise.then(function () {
              page.cleanup();
              slot.__canvas = canvas;
              slot.setAttribute("data-state", "ready");
            });
        });
      }

      function pump() {
        if (running) return;
        var slot = queue.shift();
        if (!slot) return;
        if (slot.getAttribute("data-state") !== "idle") {
          pump();
          return;
        }
        running = true;
        renderSlot(slot)
          .catch(function () {
            slot.setAttribute("data-state", "idle");
          })
          .then(function () {
            running = false;
            if (!firstDone) {
              firstDone = true;
              statusEl.style.display = "none";
              send({ type: "loaded", pages: pdf.numPages });
            }
            pump();
          });
      }

      var observer = new IntersectionObserver(
        function (entries) {
          for (var i = 0; i < entries.length; i++) {
            var slot = entries[i].target;
            if (entries[i].isIntersecting && slot.getAttribute("data-state") !== "ready") {
              if (queue.indexOf(slot) === -1) queue.push(slot);
            } else if (!entries[i].isIntersecting && slot.getAttribute("data-state") === "idle") {
              var at = queue.indexOf(slot);
              if (at !== -1) queue.splice(at, 1);
            }
          }
          pump();
        },
        { rootMargin: "900px 0px 900px 0px" }
      );

      var ticking = false;
      window.addEventListener(
        "scroll",
        function () {
          if (ticking) return;
          ticking = true;
          requestAnimationFrame(function () {
            ticking = false;
            var height = window.innerHeight;
            for (var i = 0; i < slots.length; i++) {
              var slot = slots[i];
              if (slot.getAttribute("data-state") !== "ready") continue;
              var rect = slot.getBoundingClientRect();
              if (rect.bottom < -1500 || rect.top > height + 1500) releaseSlot(slot);
            }
          });
        },
        { passive: true }
      );

      return pdf.getPage(1).then(function (first) {
        var base = first.getViewport({ scale: 1 });
        var cssWidth = Math.min(maxWidth, base.width * 1.6);
        var estimated = Math.round((cssWidth * base.height) / base.width);
        var fragment = document.createDocumentFragment();
        for (var n = 1; n <= pdf.numPages; n++) {
          var slot = document.createElement("div");
          slot.className = "slot";
          slot.setAttribute("data-page", String(n));
          slot.setAttribute("data-state", "idle");
          slot.style.height = estimated + "px";
          fragment.appendChild(slot);
          slots.push(slot);
        }
        pagesEl.appendChild(fragment);
        for (var i = 0; i < slots.length; i++) observer.observe(slots[i]);
        pump();
      });
    }).catch(function () {
      fail("This file could not be rendered inside the app.");
    });
  } catch (e) {
    fail("This file could not be rendered inside the app.");
  }
})();
</script>`;
}

function page(body: string): string {
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=3" />
<style>${PAGE_STYLE}</style>
</head>
<body>
${body}
</body>
</html>`;
}

export function buildPdfViewerHtml(sourceUrl: string, vendor?: { lib: string; worker: string }): string {
  const src = JSON.stringify(sourceUrl).replace(/</g, "\\u003c");
  const loader = `
    if (!window.pdfjsLib) {
      fail("This file could not be rendered inside the app.");
      return;
    }
    ${
      vendor
        ? `pdfjsLib.GlobalWorkerOptions.workerSrc =
      URL.createObjectURL(new Blob([window.PDF_WORKER_SOURCE], { type: "text/javascript" }));`
        : `pdfjsLib.GlobalWorkerOptions.workerSrc =
      "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";`
    }

    function openPdf() {
      // Range requests let the first page render from the first chunk, so a
      // 100 MB textbook opens in about a second instead of downloading whole.
      // Each range request is one paid read on the storage bucket, so fetch
      // 2 MB pieces only for the pages being read, not the whole file in 64 KB.
      return pdfjsLib.getDocument({
        url: ${src},
        rangeChunkSize: 2097152,
        disableAutoFetch: true,
        disableStream: true,
        isEvalSupported: false
      }).promise;
    }
`;
  // With a cached engine the viewer never touches a CDN, so it opens on a slow
  // or flaky network and cannot fail because a third-party host is unreachable.
  const engine = vendor
    ? `<script>window.PDF_WORKER_SOURCE = ${JSON.stringify(vendor.worker).replace(/<\/script/gi, "<\\/script")};</script>
<script>${vendor.lib}</script>`
    : `<script src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"></script>`;
  return page(`<div id="status">Loading document…</div>
<div id="pages"></div>
${engine}
${renderScript(loader)}`);
}

// Written once to app storage; the book file is named in the URL hash. PDF.js
// reaches it over file://, which needs allowFileAccessFromFileURLs on the WebView.
// `fetch` is removed on purpose: pdf.js would pick fetch, which refuses file://.
export function buildOfflineViewerHtml(pdfjsSource: string, pdfWorkerSource: string): string {
  const worker = JSON.stringify(pdfWorkerSource).replace(/<\/script/gi, "<\\/script");
  const loader = `
    if (!window.pdfjsLib) {
      fail("This file could not be rendered inside the app.");
      return;
    }
    var pdfName = decodeURIComponent((window.location.hash || "").replace(/^#/, ""));
    if (!pdfName) {
      fail("This saved copy could not be found.");
      return;
    }
    var workerUrl = URL.createObjectURL(new Blob([window.PDF_WORKER_SOURCE], { type: "text/javascript" }));
    pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

    function openPdf() {
      return pdfjsLib.getDocument({
        url: pdfName,
        disableRange: true,
        disableStream: true,
        isEvalSupported: false
      }).promise;
    }
`;
  return page(`<div id="status">Opening your saved copy…</div>
<div id="pages"></div>
<script>window.fetch = undefined; window.PDF_WORKER_SOURCE = ${worker};</script>
<script>${pdfjsSource}</script>
${renderScript(loader)}`);
}
