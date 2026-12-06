import { GoogleGenAI } from "@google/genai";
import Groq from "groq-sdk";
import { z } from "zod";
import type { BreakEvenResult } from "@/lib/finance/breakEven";
import { BreakEvenInputSchema } from "@/lib/finance/breakEven";
import type { ConfidenceLevel, ScoringResult } from "@/lib/scoring";

export const AdviceBodySchema = z
  .object({
    jenis: z.string().trim().max(100).optional(),
    modal: z.number().nonnegative().optional(),
    target: z.string().trim().max(100).optional(),
    simulasi: BreakEvenInputSchema.optional(),
  })
  .optional();

export const AiAdviceSchema = z.object({
  kelebihan: z.array(z.string().min(1)).min(1).max(6),
  risiko: z.array(z.string().min(1)).min(1).max(6),
  strategi: z.array(z.string().min(1)).min(1).max(6),
});

export type AiAdvice = z.infer<typeof AiAdviceSchema>;

export type BusinessPlanInput = {
  jenis?: string;
  modal?: number;
  target?: string;
};

export type AiInputPayload = {
  lokasi: string;
  radius_km: number;
  keyakinan_data: ConfidenceLevel;
  rencana_user: BusinessPlanInput;
  simulasi?: BreakEvenResult;
  kategori: Array<{
    nama: string;
    skor: number | null;
    permintaan: number;
    persaingan: number;
    jumlah_kompetitor: number;
    kepadatan_per_km2: number;
  }>;
};

export type AiAdvisorResult =
  | {
      available: true;
      provider: "groq" | "gemini";
      advice: AiAdvice;
    }
  | {
      available: false;
      provider: null;
      advice: null;
      error: string;
    };

const SYSTEM_PROMPT = `Kamu adalah konsultan bisnis UMKM di Indonesia.
Tugasmu menjelaskan hasil analisis lokasi dalam bahasa Indonesia yang ringkas, jelas, dan konkret.
Aturan wajib:
1. HANYA gunakan angka yang ada di JSON input (skor, permintaan, persaingan, jumlah_kompetitor, kepadatan_per_km2, radius_km, serta seluruh angka pada objek simulasi jika tersedia). Jangan pernah mengarang angka baru.
2. Jika objek simulasi tersedia, sebutkan angka hasil simulasi balik modal (seperti omzetBulanan, labaBersihBulanan, bepBulan, unitImpasPerBulan, status) secara akurat dalam penjelasanmu.
3. Jawab HANYA dengan JSON valid tanpa markdown atau teks tambahan, sesuai skema:
{"kelebihan": ["..."], "risiko": ["..."], "strategi": ["..."]}
Masing-masing berisi 2-4 poin singkat.`;

export function buildAiPayload(
  address: string | null,
  scores: ScoringResult,
  businessPlan?: BusinessPlanInput | null,
  simulasi?: BreakEvenResult,
): AiInputPayload {
  return {
    lokasi: address || `${scores.point.lat.toFixed(4)}, ${scores.point.lng.toFixed(4)}`,
    radius_km: scores.radiusKm,
    keyakinan_data: scores.confidence.level,
    rencana_user: businessPlan ?? {},
    ...(simulasi ? { simulasi } : {}),
    kategori: scores.categories.map((c) => ({
      nama: c.name,
      skor: c.score,
      permintaan: Number(c.demand.toFixed(2)),
      persaingan: Number(c.supply.toFixed(2)),
      jumlah_kompetitor: c.competitorCount,
      kepadatan_per_km2: Number(c.densityPerKm2.toFixed(2)),
    })),
  };
}

function parseAndValidateAdvice(rawText: string): AiAdvice {
  const trimmed = rawText.trim();
  const jsonText = trimmed.startsWith("```")
    ? trimmed.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "")
    : trimmed;
  const parsed: unknown = JSON.parse(jsonText);
  return AiAdviceSchema.parse(parsed);
}

async function callGroqOnce(userContent: string): Promise<string> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    throw new Error("GROQ_API_KEY not configured");
  }

  const client = new Groq({ apiKey });
  const model = process.env.GROQ_MODEL ?? "qwen/qwen3.8-27b";

  const completion = await client.chat.completions.create({
    model,
    temperature: 0.3,
    max_tokens: 700,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: userContent },
    ],
  });

  const text = completion.choices[0]?.message?.content;
  if (!text) {
    throw new Error("Empty Groq response");
  }
  return text;
}

async function callGeminiOnce(userContent: string): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY not configured");
  }

  const ai = new GoogleGenAI({ apiKey });
  const model = process.env.GEMINI_MODEL ?? "gemini-3.5-flash-lite";

  const response = await ai.models.generateContent({
    model,
    contents: `${SYSTEM_PROMPT}\n\nData analisis:\n${userContent}`,
    config: {
      temperature: 0.3,
      maxOutputTokens: 1500,
      responseMimeType: "application/json",
    },
  });

  const text = response.text;
  if (!text) {
    throw new Error("Empty Gemini response");
  }
  return text;
}

async function tryProviderWithRetry(
  caller: (prompt: string) => Promise<string>,
  payloadJson: string,
): Promise<AiAdvice> {
  const firstRaw = await caller(payloadJson);
  try {
    return parseAndValidateAdvice(firstRaw);
  } catch {
    const retryPrompt = `${payloadJson}\n\nOutput sebelumnya tidak sesuai skema JSON. Kembalikan JSON valid dengan kunci kelebihan, risiko, strategi (masing-masing array string tidak kosong).`;
    const secondRaw = await caller(retryPrompt);
    return parseAndValidateAdvice(secondRaw);
  }
}

export async function generateBusinessAdvice(payload: AiInputPayload): Promise<AiAdvisorResult> {
  const payloadJson = JSON.stringify(payload);
  const errors: string[] = [];

  if (process.env.GROQ_API_KEY) {
    try {
      const advice = await tryProviderWithRetry(callGroqOnce, payloadJson);
      return { available: true, provider: "groq", advice };
    } catch (error) {
      errors.push(`Groq: ${error instanceof Error ? error.message : String(error)}`);
    }
  } else {
    errors.push("Groq: GROQ_API_KEY not configured");
  }

  if (process.env.GEMINI_API_KEY) {
    try {
      const advice = await tryProviderWithRetry(callGeminiOnce, payloadJson);
      return { available: true, provider: "gemini", advice };
    } catch (error) {
      errors.push(`Gemini: ${error instanceof Error ? error.message : String(error)}`);
    }
  } else {
    errors.push("Gemini: GEMINI_API_KEY not configured");
  }

  return {
    available: false,
    provider: null,
    advice: null,
    error: `AI unavailable (${errors.join("; ")})`,
  };
}
