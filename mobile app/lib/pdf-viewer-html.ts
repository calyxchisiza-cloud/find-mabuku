// Android WebView cannot display PDFs natively, so the reading room renders the
// pages with PDF.js inside the WebView. Two modes:
//  - online: pdf.js comes from the CDN and fetches the signed storage URL.
//  - offline: pdf.js, its worker and the PDF bytes are inlined so nothing needs
//    the network. `sourceUrl` must be directly fetchable (the /manus-storage 307
//    has no CORS header, so the app resolves the signed URL natively first).

const PAGE_STYLE = `
  html, body { margin: 0; padding: 0; background: #FAF7F0; }
  #status { padding: 32px 24px; text-align: center; color: #6B756B; font: 14px/1.5 -apple-system, "Segoe UI", Roboto, sans-serif; }
  #pages { padding: 10px; }
  .page { display: block; width: 100%; height: auto; margin: 0 auto 12px; background: #fff; border-radius: 4px; box-shadow: 0 1px 6px rgba(28, 42, 33, 0.16); }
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
      statusEl.style.display = "none";
      send({ type: "loaded", pages: pdf.numPages });

      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var maxWidth = Math.min(window.innerWidth, 900) - 20;

      function renderPage(n) {
        return pdf.getPage(n).then(function (page) {
          var base = page.getViewport({ scale: 1 });
          var cssWidth = Math.min(maxWidth, base.width * 1.6);
          var renderViewport = page.getViewport({ scale: (cssWidth / base.width) * dpr });
          var canvas = document.createElement("canvas");
          canvas.className = "page";
          canvas.width = renderViewport.width;
          canvas.height = renderViewport.height;
          pagesEl.appendChild(canvas);
          return page
            .render({ canvasContext: canvas.getContext("2d"), viewport: renderViewport })
            .promise.then(function () {
              page.cleanup();
              return n < pdf.numPages ? renderPage(n + 1) : null;
            });
        });
      }

      return renderPage(1);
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

export function buildPdfViewerHtml(sourceUrl: string): string {
  const src = JSON.stringify(sourceUrl).replace(/</g, "\\u003c");
  const loader = `
    if (!window.pdfjsLib) {
      fail("This file could not be rendered inside the app.");
      return;
    }
    pdfjsLib.GlobalWorkerOptions.workerSrc =
      "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

    function openPdf() {
      return pdfjsLib.getDocument({
        url: ${src},
        disableRange: true,
        disableStream: true,
        isEvalSupported: false
      }).promise;
    }
`;
  return page(`<div id="status">Loading document…</div>
<div id="pages"></div>
<script src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"></script>
${renderScript(loader)}`);
}

export function buildOfflinePdfViewerHtml(pdfBase64: string, pdfjsSource: string, pdfWorkerSource: string): string {
  const worker = JSON.stringify(pdfWorkerSource).replace(/<\/script/gi, "<\\/script");
  const loader = `
    if (!window.pdfjsLib) {
      fail("This file could not be rendered inside the app.");
      return;
    }
    var bin = atob(window.PDF_BASE64);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    var workerUrl = URL.createObjectURL(new Blob([window.PDF_WORKER_SOURCE], { type: "text/javascript" }));
    pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

    function openPdf() {
      return pdfjsLib.getDocument({ data: bytes, isEvalSupported: false }).promise;
    }
`;
  return page(`<div id="status">Loading saved document…</div>
<div id="pages"></div>
<script>window.PDF_BASE64 = "${pdfBase64}"; window.PDF_WORKER_SOURCE = ${worker};</script>
<script>${pdfjsSource}</script>
${renderScript(loader)}`);
}
