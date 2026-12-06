import { z } from "zod";

export const BreakEvenInputSchema = z.object({
  modalAwal: z.number().finite().positive("Modal awal harus lebih dari 0"),
  hargaJual: z.number().finite().positive("Harga jual harus lebih dari 0"),
  hppPerUnit: z.number().finite().nonnegative("HPP per unit tidak boleh negatif"),
  biayaBulanan: z.number().finite().nonnegative("Biaya bulanan tidak boleh negatif"),
  penjualanPerHari: z.number().finite().nonnegative("Penjualan per hari tidak boleh negatif"),
  hariBukaPerBulan: z
    .number()
    .finite()
    .int("Hari buka per bulan harus bilangan bulat")
    .min(1, "Hari buka per bulan minimal 1")
    .max(31, "Hari buka per bulan maksimal 31")
    .default(26),
});

export type BreakEvenInput = z.input<typeof BreakEvenInputSchema>;

export type BreakEvenStatus = "untung" | "impas" | "rugi";

export type BreakEvenResult = {
  labaKotorPerUnit: number;
  unitPerBulan: number;
  omzetBulanan: number;
  labaBersihBulanan: number;
  bepBulan: number | null;
  unitImpasPerBulan: number | null;
  status: BreakEvenStatus;
};

function ceilWithPrecision(value: number): number {
  return Math.ceil(Number(value.toFixed(9)));
}

export function computeBreakEven(rawInput: BreakEvenInput): BreakEvenResult {
  const input = BreakEvenInputSchema.parse(rawInput);

  const labaKotorPerUnit = input.hargaJual - input.hppPerUnit;
  const unitPerBulan = input.penjualanPerHari * input.hariBukaPerBulan;
  const omzetBulanan = input.hargaJual * unitPerBulan;
  const labaBersihBulanan = labaKotorPerUnit * unitPerBulan - input.biayaBulanan;

  const bepBulan =
    labaBersihBulanan > 0 ? ceilWithPrecision((input.modalAwal / labaBersihBulanan) * 10) / 10 : null;

  const unitImpasPerBulan =
    labaKotorPerUnit > 0 ? ceilWithPrecision(input.biayaBulanan / labaKotorPerUnit) : null;

  const status: BreakEvenStatus =
    labaBersihBulanan > 0 ? "untung" : labaBersihBulanan === 0 ? "impas" : "rugi";

  return {
    labaKotorPerUnit,
    unitPerBulan,
    omzetBulanan,
    labaBersihBulanan,
    bepBulan,
    unitImpasPerBulan,
    status,
  };
}
