/**
 * Turns the report HTML into a real A4 PDF on the device.
 *
 * The browser itself draws the page (via html-to-image), so Hebrew, right-to-left
 * text and emoji look exactly as on screen; jsPDF only assembles the pages.
 * Page breaks fall between table rows and sections, never through a line.
 * Both libraries load only when a report is made.
 */
import type { DoctorReport } from './doctorReport';
import { deliverFile } from '../native/files';

const PAGE_W_PX = 794; // A4 width at 96 dpi
const PAGE_H_PX = 1123; // A4 height at 96 dpi
const MARGIN_PX = 30; // top and bottom margin on every page
const A4_W_MM = 210;
const MM_PER_PX = A4_W_MM / PAGE_W_PX;

/** Elements a page break may follow. */
const BREAK_AFTER = 'tr, .header, .meta-grid, .alert-safe, .alert-sensitive, .section-title, .summary-grid, .chart, .legend, .note, .footer, h3';

export const choosePageBreaks = (totalHeight: number, candidates: number[], pageContent: number): number[] => {
  const sorted = [...new Set(candidates.map(Math.round))].filter(c => c > 0 && c < totalHeight).sort((a, b) => a - b);
  const cuts: number[] = [];
  let top = 0;
  while (totalHeight - top > pageContent) {
    const limit = top + pageContent;
    // Prefer the last break that still fills at least a third of the page.
    const options = sorted.filter(c => c > top + pageContent / 3 && c <= limit);
    const cut = options.length ? options[options.length - 1] : limit;
    cuts.push(cut);
    top = cut;
  }
  return cuts;
};

export const renderReportPdf = async (report: DoctorReport): Promise<Blob> => {
  const [{ jsPDF }, htmlToImage] = await Promise.all([import('jspdf'), import('html-to-image')]);

  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = `position:fixed;top:0;left:-${PAGE_W_PX * 2}px;width:${PAGE_W_PX}px;background:#fff;pointer-events:none;`;
  const style = document.createElement('style');
  style.textContent = report.css;
  const root = document.createElement('div');
  root.className = 'tm-report';
  root.setAttribute('dir', 'rtl');
  root.innerHTML = report.body;
  host.append(style, root);
  document.body.appendChild(host);

  try {
    if (document.fonts?.ready) await document.fonts.ready;
    const rootTop = root.getBoundingClientRect().top;
    const totalHeight = Math.ceil(root.scrollHeight);
    const candidates = Array.from(root.querySelectorAll(BREAK_AFTER)).map(el => el.getBoundingClientRect().bottom - rootTop);
    const pageContent = PAGE_H_PX - 2 * MARGIN_PX;
    const cuts = choosePageBreaks(totalHeight, candidates, pageContent);
    const slices = [0, ...cuts].map((start, i) => [start, i < cuts.length ? cuts[i] : totalHeight] as const);

    const pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
    pdf.setProperties({ title: report.title, creator: 'TeimaLI' });

    for (let i = 0; i < slices.length; i++) {
      const [start, end] = slices[i];
      const height = Math.max(1, end - start);
      const image = await htmlToImage.toJpeg(root, {
        quality: 0.88,
        pixelRatio: 2,
        backgroundColor: '#ffffff',
        width: PAGE_W_PX,
        height,
        skipFonts: true,
        style: { transform: `translateY(-${start}px)`, transformOrigin: 'top right' },
      });
      if (i > 0) pdf.addPage();
      pdf.addImage(image, 'JPEG', 0, MARGIN_PX * MM_PER_PX, A4_W_MM, height * MM_PER_PX, undefined, 'FAST');
      pdf.setFontSize(8);
      pdf.setTextColor(148, 163, 184);
      pdf.text(`${i + 1} / ${slices.length}`, A4_W_MM / 2, 290, { align: 'center' });
    }
    return pdf.output('blob');
  } finally {
    host.remove();
  }
};

/** Builds the PDF and saves or shares it. Returns false if it failed or was cancelled. */
export const shareReportPdf = async (report: DoctorReport): Promise<boolean> => {
  const blob = await renderReportPdf(report);
  return deliverFile(blob, report.fileName, report.title);
};
