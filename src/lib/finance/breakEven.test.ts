import { describe, expect, it } from "vitest";
import { computeBreakEven } from "./breakEven";

describe("computeBreakEven", () => {
  it("computes normal profitable break-even with default 26 open days", () => {
    const result = computeBreakEven({
      modalAwal: 15_000_000,
      hargaJual: 20_000,
      hppPerUnit: 8_000,
      biayaBulanan: 3_000_000,
      penjualanPerHari: 25,
    });

    expect(result).toEqual({
      labaKotorPerUnit: 12_000,
      unitPerBulan: 650,
      omzetBulanan: 13_000_000,
      labaBersihBulanan: 4_800_000,
      bepBulan: 3.2,
      unitImpasPerBulan: 250,
      status: "untung",
    });
  });

  it("returns impas when net profit is exactly zero", () => {
    const result = computeBreakEven({
      modalAwal: 10_000_000,
      hargaJual: 20_000,
      hppPerUnit: 10_000,
      biayaBulanan: 2_600_000,
      penjualanPerHari: 10,
      hariBukaPerBulan: 26,
    });

    expect(result.labaBersihBulanan).toBe(0);
    expect(result.bepBulan).toBeNull();
    expect(result.unitImpasPerBulan).toBe(260);
    expect(result.status).toBe("impas");
  });

  it("returns rugi when monthly expenses exceed gross profit", () => {
    const result = computeBreakEven({
      modalAwal: 10_000_000,
      hargaJual: 15_000,
      hppPerUnit: 10_000,
      biayaBulanan: 3_000_000,
      penjualanPerHari: 10,
      hariBukaPerBulan: 20,
    });

    expect(result.labaBersihBulanan).toBe(-2_000_000);
    expect(result.bepBulan).toBeNull();
    expect(result.unitImpasPerBulan).toBe(600);
    expect(result.status).toBe("rugi");
  });

  it("handles hppPerUnit >= hargaJual with null unitImpasPerBulan and bepBulan", () => {
    const equalResult = computeBreakEven({
      modalAwal: 5_000_000,
      hargaJual: 10_000,
      hppPerUnit: 10_000,
      biayaBulanan: 1_000_000,
      penjualanPerHari: 15,
    });

    expect(equalResult.labaKotorPerUnit).toBe(0);
    expect(equalResult.unitImpasPerBulan).toBeNull();
    expect(equalResult.bepBulan).toBeNull();
    expect(equalResult.status).toBe("rugi");

    const negativeMarginResult = computeBreakEven({
      modalAwal: 5_000_000,
      hargaJual: 10_000,
      hppPerUnit: 12_000,
      biayaBulanan: 0,
      penjualanPerHari: 15,
    });

    expect(negativeMarginResult.labaKotorPerUnit).toBe(-2_000);
    expect(negativeMarginResult.unitImpasPerBulan).toBeNull();
    expect(negativeMarginResult.bepBulan).toBeNull();
    expect(negativeMarginResult.status).toBe("rugi");
  });

  it("handles zero daily sales", () => {
    const result = computeBreakEven({
      modalAwal: 5_000_000,
      hargaJual: 20_000,
      hppPerUnit: 10_000,
      biayaBulanan: 500_000,
      penjualanPerHari: 0,
    });

    expect(result.unitPerBulan).toBe(0);
    expect(result.omzetBulanan).toBe(0);
    expect(result.labaBersihBulanan).toBe(-500_000);
    expect(result.bepBulan).toBeNull();
    expect(result.unitImpasPerBulan).toBe(50);
    expect(result.status).toBe("rugi");
  });

  it("rejects invalid inputs", () => {
    expect(() =>
      computeBreakEven({
        modalAwal: 0,
        hargaJual: 20_000,
        hppPerUnit: 10_000,
        biayaBulanan: 1_000_000,
        penjualanPerHari: 10,
      }),
    ).toThrow();

    expect(() =>
      computeBreakEven({
        modalAwal: 10_000_000,
        hargaJual: -1,
        hppPerUnit: 10_000,
        biayaBulanan: 1_000_000,
        penjualanPerHari: 10,
      }),
    ).toThrow();

    expect(() =>
      computeBreakEven({
        modalAwal: 10_000_000,
        hargaJual: 20_000,
        hppPerUnit: -100,
        biayaBulanan: 1_000_000,
        penjualanPerHari: 10,
      }),
    ).toThrow();

    expect(() =>
      computeBreakEven({
        modalAwal: 10_000_000,
        hargaJual: 20_000,
        hppPerUnit: 10_000,
        biayaBulanan: 1_000_000,
        penjualanPerHari: 10,
        hariBukaPerBulan: 32,
      }),
    ).toThrow();
  });
});
