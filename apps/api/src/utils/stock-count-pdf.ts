import PDFDocument from "pdfkit";
import { fileURLToPath } from "node:url";
import type { Response } from "express";
import { runsFor } from "./report-pdf.js";

// Printable stock-count sheet: one row per variant, to be filled by hand.
// Columns (right to left): # | item | supplier no. | supplier name |
// expected | actual count (empty box) | matches (checkbox).
export type StockCountSheetRow = {
  name: string;
  options: string;
  supplierCode: string;
  supplierAutoCode: string;
  supplierName: string;
  expected: number;
};
export type StockCountSheet = {
  id: string;
  location: string;
  cutoff: Date;
  modeLabel: string;
  rows: StockCountSheetRow[];
};

const INK = "#171717";
const GRAY = "#666666";
const GOLD = "#D4AF37";
const HEAD_BG = "#eeeeee";
const LINE = "#bdbdbd";

const asset = (name: string) =>
  fileURLToPath(new URL(`../../assets/${name}`, import.meta.url));

const cairoDate = (d: Date) => {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Africa/Cairo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(d)
      .map((x) => [x.type, x.value]),
  );
  return {
    date: `${p.year}-${p.month}-${p.day}`,
    time: `${p.hour}:${p.minute}`,
  };
};

export async function stockCountSheetPdf(
  res: Response,
  sheet: StockCountSheet,
  options: { disposition?: "inline" | "attachment" } = {},
) {
  const title = "ورقة جرد المخزون";
  const pdf = new PDFDocument({
    size: "A4",
    layout: "landscape",
    margin: 32,
    bufferPages: true,
    info: { Title: title, Author: "A&Z Girls Fashion" },
  });
  const done = new Promise<void>((resolve, reject) => {
    res.on("finish", resolve);
    res.on("error", reject);
    pdf.on("error", reject);
  });
  res.set({
    "Content-Type": "application/pdf",
    "Content-Disposition": `${options.disposition ?? "inline"}; filename=stock-count-${sheet.id.slice(0, 8)}.pdf`,
    "Cache-Control": "no-store",
  });
  pdf.pipe(res);
  pdf.registerFont("Arabic", asset("Amiri-Regular.ttf"));

  const M = 32;
  const W = pdf.page.width - M * 2;
  const bottomLimit = pdf.page.height - 44;
  const fractions = [0.04, 0.3, 0.15, 0.16, 0.08, 0.15, 0.12];
  const widths = fractions.map((f) => f * W);
  // Right-to-left: column 0 sits at the right edge.
  const xs = widths.map(
    (_, i) => M + W - widths.slice(0, i + 1).reduce((s, v) => s + v, 0),
  );
  const labels = [
    "#",
    "اسم الصنف",
    "رقم المورد",
    "اسم المورد",
    "المتوقع",
    "العدد الفعلي",
    "مطابق",
  ];

  const fontFor = (v: string) =>
    /^[\x20-\x7e]*$/.test(v) ? "Helvetica" : "Arabic";
  const runW = (v: string, size: number) =>
    pdf.font(fontFor(v)).fontSize(size).widthOfString(v, { features: [] });
  const measure = (v: string, size: number) =>
    runsFor(v).reduce((s, r) => s + runW(r.text, size), 0);
  const draw = (
    v: string,
    x: number,
    top: number,
    w: number,
    size: number,
    align: "right" | "center" | "left" = "right",
    color = INK,
  ) => {
    pdf.fillColor(color);
    const runs = runsFor(v);
    const total = runs.reduce((s, r) => s + runW(r.text, size), 0);
    let cur =
      align === "right"
        ? x + w - total
        : align === "center"
          ? x + (w - total) / 2
          : x;
    for (const r of runs) {
      pdf.font(fontFor(r.text)).fontSize(size).text(r.text, cur, top, {
        lineBreak: false,
        features: [],
      });
      cur += runW(r.text, size);
    }
  };
  const wrap = (v: string, w: number, size: number, max = 2): string[] => {
    if (!v) return [];
    const out: string[] = [];
    let line = "";
    for (const word of v.split(/\s+/).filter(Boolean)) {
      const c = line ? `${line} ${word}` : word;
      if (measure(c, size) <= w) line = c;
      else {
        if (line) out.push(line);
        line = word;
      }
    }
    if (line) out.push(line);
    if (out.length > max) {
      out.length = max;
      out[max - 1] = `${out[max - 1]!}…`;
    }
    return out;
  };

  let y = 0;
  const NAME = 11.5;
  const SMALL = 9.5;
  const LH = 19;

  const header = () => {
    draw("A&Z Girls Fashion", M, 24, W, 15);
    draw(title, M, 44, W, 17);
    // Label and value are drawn separately: a date inside an Arabic run
    // would be reordered by the bidi pass.
    const pair = (label: string, value: string, right: number, top: number) => {
      const lw = measure(`${label}:`, 10.5) + 4;
      draw(`${label}:`, M, top, right - M, 10.5);
      const vw = measure(value, 10.5);
      draw(value, M, top, right - M - lw, 10.5);
      return right - lw - vw - 22;
    };
    const at = cairoDate(sheet.cutoff);
    let x = M + W;
    x = pair("المخزن", sheet.location, x, 70);
    x = pair("لقطة المخزون", at.date, x, 70);
    pair("الساعة", at.time, x, 70);
    x = M + W;
    x = pair("الأسلوب", sheet.modeLabel, x, 88);
    pair("رقم الجلسة", sheet.id.slice(0, 8), x, 88);
    draw(
      "اسم القائم بالجرد: ........................",
      M,
      24,
      W / 2,
      10.5,
      "left",
    );
    draw("التاريخ: ....................", M, 44, W / 2, 10.5, "left");
    pdf.rect(M, 104, W, 2).fill(GOLD);
    y = 112;
    const h = 26;
    pdf.rect(M, y, W, h).fill(HEAD_BG);
    labels.forEach((l, i) => draw(l, xs[i]!, y + 6, widths[i]!, 11, "center"));
    pdf.strokeColor(LINE).lineWidth(0.7).rect(M, y, W, h).stroke();
    y += h;
  };

  header();
  let n = 0;
  for (const r of sheet.rows) {
    n++;
    const nameLines = wrap(r.name, widths[1]! - 12, NAME);
    const optLines = wrap(r.options, widths[1]! - 12, SMALL, 1);
    const codeLines = [r.supplierCode, r.supplierAutoCode].filter(Boolean);
    const nameBlock = nameLines.length + optLines.length;
    const rowH = Math.max(42, Math.max(nameBlock, codeLines.length) * LH + 12);
    if (y + rowH > bottomLimit) {
      pdf.addPage();
      header();
    }
    const top = y;
    // Cell text, vertically centred.
    const textTop = (lines: number) => top + (rowH - lines * LH) / 2 + 1;
    draw(
      String(n),
      xs[0]!,
      top + rowH / 2 - 6,
      widths[0]!,
      SMALL,
      "center",
      GRAY,
    );
    let ty = textTop(nameBlock);
    for (const l of nameLines) {
      draw(l, xs[1]!, ty, widths[1]! - 6, NAME);
      ty += LH;
    }
    for (const l of optLines) {
      draw(l, xs[1]!, ty, widths[1]! - 6, SMALL, "right", GRAY);
      ty += LH;
    }
    ty = textTop(codeLines.length);
    for (const l of codeLines) {
      draw(l, xs[2]!, ty, widths[2]! - 6, SMALL + 1);
      ty += LH;
    }
    const sup = wrap(r.supplierName, widths[3]! - 12, SMALL + 1, 2);
    ty = textTop(sup.length);
    for (const l of sup) {
      draw(l, xs[3]!, ty, widths[3]! - 6, SMALL + 1);
      ty += LH;
    }
    draw(
      String(r.expected),
      xs[4]!,
      top + rowH / 2 - 8,
      widths[4]!,
      13,
      "center",
    );
    // Actual count: empty write-in box. Matches: checkbox.
    pdf
      .strokeColor("#444444")
      .lineWidth(0.9)
      .rect(xs[5]! + 12, top + 6, widths[5]! - 24, rowH - 12)
      .stroke();
    const box = 16;
    pdf
      .rect(xs[6]! + (widths[6]! - box) / 2, top + (rowH - box) / 2, box, box)
      .stroke();
    // Row grid.
    pdf.strokeColor(LINE).lineWidth(0.5);
    pdf.rect(M, top, W, rowH).stroke();
    for (let i = 1; i < xs.length; i++) {
      pdf
        .moveTo(xs[i]! + widths[i]!, top)
        .lineTo(xs[i]! + widths[i]!, top + rowH)
        .stroke();
    }
    pdf
      .moveTo(xs[6]!, top)
      .lineTo(xs[6]!, top + rowH)
      .stroke();
    y += rowH;
  }

  if (!sheet.rows.length) draw("لا توجد أصناف في هذه الجلسة", M, y + 20, W, 12);

  const pages = pdf.bufferedPageRange();
  for (let p = 0; p < pages.count; p++) {
    pdf.switchToPage(p);
    const bottom = pdf.page.margins.bottom;
    pdf.page.margins.bottom = 0;
    draw(
      `${p + 1} / ${pages.count}`,
      M,
      pdf.page.height - 28,
      W,
      9,
      "center",
      GRAY,
    );
    pdf.page.margins.bottom = bottom;
  }
  pdf.end();
  await done;
}
