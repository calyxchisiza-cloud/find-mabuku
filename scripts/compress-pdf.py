"""Shrink a PDF for readers on mobile data.

Downsamples images above 150 dpi to 120 dpi as JPEG (quality 60) and rewrites
the file with unused objects removed and streams compressed. Text and vector
drawings are untouched, so the book reads the same on a phone screen.

    python scripts/compress-pdf.py input.pdf output.pdf

Needs PyMuPDF 1.24.10 or later: python -m pip install --user pymupdf
"""

import sys

import pymupdf


def main() -> None:
    if len(sys.argv) != 3:
        sys.exit("usage: compress-pdf.py input.pdf output.pdf")
    source, target = sys.argv[1], sys.argv[2]
    doc = pymupdf.open(source)
    doc.rewrite_images(dpi_threshold=150, dpi_target=120, quality=60, lossy=True, lossless=True, bitonal=True, color=True, gray=True)
    doc.save(target, garbage=4, deflate=True, deflate_images=True, deflate_fonts=True, use_objstms=1)
    doc.close()


if __name__ == "__main__":
    main()
