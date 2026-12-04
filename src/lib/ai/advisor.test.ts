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
