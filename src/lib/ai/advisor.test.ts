import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AiInputPayload } from "./advisor";

const mockGroqCreate = vi.fn();
const mockGeminiGenerate = vi.fn();

vi.mock("groq-sdk", () => ({
  default: class MockGroq {
    chat = {
      completions: {
        create: mockGroqCreate,
      },
    };
  },
}));

vi.mock("@google/genai", () => ({
  GoogleGenAI: class MockGoogleGenAI {
    models = {
      generateContent: mockGeminiGenerate,
    };
  },
}));

const samplePayload: AiInputPayload = {
  lokasi: "Pusat Kota Indramayu",
  radius_km: 1,
  keyakinan_data: "Rendah",
  rencana_user: { jenis: "Kafe", modal: 25000000, target: "Mahasiswa" },
  kategori: [
    {
      nama: "Kafe / Kopi",
      skor: null,
      permintaan: 4.25,
      persaingan: 0,
      jumlah_kompetitor: 0,
      kepadatan_per_km2: 0,
    },
  ],
};

describe("generateBusinessAdvice", () => {
  const prevGroq = process.env.GROQ_API_KEY;
  const prevGemini = process.env.GEMINI_API_KEY;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.GROQ_API_KEY = "mock-groq-key";
    process.env.GEMINI_API_KEY = "mock-gemini-key";
  });

  afterEach(() => {
    process.env.GROQ_API_KEY = prevGroq;
    process.env.GEMINI_API_KEY = prevGemini;
  });

  it("falls back to Gemini in the same call when Groq fails", async () => {
    mockGroqCreate.mockRejectedValueOnce(new Error("401 Invalid API Key"));
    mockGeminiGenerate.mockResolvedValueOnce({
      text: JSON.stringify({
        kelebihan: ["Permintaan Kafe / Kopi tercatat 4.25."],
        risiko: ["Keyakinan data masih Rendah."],
        strategi: ["Gunakan modal 25000000 secara bertahap."],
      }),
    });

    const { generateBusinessAdvice } = await import("./advisor");
    const result = await generateBusinessAdvice(samplePayload);

    expect(mockGroqCreate).toHaveBeenCalledTimes(1);
    expect(mockGeminiGenerate).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      available: true,
      provider: "gemini",
      advice: {
        kelebihan: ["Permintaan Kafe / Kopi tercatat 4.25."],
        risiko: ["Keyakinan data masih Rendah."],
        strategi: ["Gunakan modal 25000000 secara bertahap."],
      },
    });
  });
});

describe("AdviceBodySchema and buildAiPayload", () => {
  it("validates advice request with and without simulasi", async () => {
    const { AdviceBodySchema, buildAiPayload } = await import("./advisor");

    expect(AdviceBodySchema.parse(undefined)).toBeUndefined();
    expect(
      AdviceBodySchema.parse({
        jenis: "Kafe",
        modal: 15_000_000,
        target: "Mahasiswa",
      }),
    ).toEqual({
      jenis: "Kafe",
      modal: 15_000_000,
      target: "Mahasiswa",
    });

    const withSimulasi = AdviceBodySchema.parse({
      jenis: "Kafe",
      simulasi: {
        modalAwal: 15_000_000,
        hargaJual: 20_000,
        hppPerUnit: 8_000,
        biayaBulanan: 3_000_000,
        penjualanPerHari: 25,
      },
    });

    expect(withSimulasi?.simulasi?.hariBukaPerBulan).toBe(26);

    expect(() =>
      AdviceBodySchema.parse({
        simulasi: {
          modalAwal: -100,
          hargaJual: 20_000,
          hppPerUnit: 8_000,
          biayaBulanan: 3_000_000,
          penjualanPerHari: 25,
        },
      }),
    ).toThrow();

    const payload = buildAiPayload(
      "Indramayu",
      {
        point: { lat: -6.4086, lng: 108.282 },
        radiusKm: 1,
        confidence: { level: "Rendah", totalBusinesses: 1, scaledCount: 1 },
        totalBusinesses: 1,
        categories: [],
        competitors: [],
        demandPoints: [],
      },
      { jenis: "Kafe" },
      {
        labaKotorPerUnit: 12_000,
        unitPerBulan: 650,
        omzetBulanan: 13_000_000,
        labaBersihBulanan: 4_800_000,
        bepBulan: 3.2,
        unitImpasPerBulan: 250,
        status: "untung",
      },
    );

    expect(payload.simulasi?.bepBulan).toBe(3.2);
  });
});
