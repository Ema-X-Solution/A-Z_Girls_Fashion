import { describe, expect, it } from "vitest";
import { PassThrough } from "node:stream";
import { stockCountSheetPdf } from "../apps/api/src/utils/stock-count-pdf.js";

describe("stock count sheet PDF", () => {
  it("renders an A4 landscape multi-page sheet", async () => {
    const chunks: Buffer[] = [];
    const res = new PassThrough() as unknown as PassThrough & {
      set: (h: Record<string, string>) => void;
    };
    const headers: Record<string, string> = {};
    res.set = (h) => Object.assign(headers, h);
    res.on("data", (c: Buffer) => chunks.push(c));
    const rows = Array.from({ length: 40 }, (_, i) => ({
      name: `فستان رقم ${i + 1}`,
      options: "M / أسود",
      supplierCode: "27001",
      supplierAutoCode: "SUP-0001",
      supplierName: "مصنع النور",
      expected: i,
    }));
    await stockCountSheetPdf(res as never, {
      id: "3f9c2a1e-0000-4000-8000-000000000000",
      location: "المخزن الرئيسي",
      cutoff: new Date("2026-12-02T09:41:00Z"),
      modeLabel: "لقطة ثابتة مع إيقاف الحركة",
      rows,
    });
    const pdf = Buffer.concat(chunks);
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(headers["Content-Type"]).toBe("application/pdf");
    const pages = pdf.toString("latin1").match(/\/Type \/Page\b/g)!.length;
    expect(pages).toBeGreaterThan(1);
  });
});
