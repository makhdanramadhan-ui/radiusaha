import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  AdviceBodySchema,
  buildAiPayload,
  generateBusinessAdvice,
  type BusinessPlanInput,
} from "@/lib/ai/advisor";
import { handleApiError } from "@/lib/api/http";
import { computeBreakEven } from "@/lib/finance/breakEven";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { getReportWithCompetitors, stripRawPois } from "@/lib/supabase/reports";

function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

function hashIp(ip: string): string {
  const salt = process.env.IP_HASH_SALT ?? "radiusaha-default-salt";
  return crypto.createHash("sha256").update(`${salt}:${ip}`).digest("hex");
}

function sameBusinessPlan(a: BusinessPlanInput | null, b: BusinessPlanInput | undefined): boolean {
  if (!b) return true;
  return (
    (a?.jenis ?? undefined) === b.jenis &&
    (a?.modal ?? undefined) === b.modal &&
    (a?.target ?? undefined) === b.target
  );
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    const { id } = await context.params;
    let body: unknown = undefined;
    const rawBody = await request.text();
    if (rawBody.trim().length > 0) {
      body = JSON.parse(rawBody);
    }
    const parsedBody = AdviceBodySchema.parse(body);

    const hasBusinessPlanFields =
      parsedBody !== undefined &&
      (parsedBody.jenis !== undefined ||
        parsedBody.modal !== undefined ||
        parsedBody.target !== undefined);

    const parsedPlan: BusinessPlanInput | undefined = hasBusinessPlanFields
      ? {
          jenis: parsedBody.jenis,
          modal: parsedBody.modal,
          target: parsedBody.target,
        }
      : undefined;

    const simulasiResult = parsedBody?.simulasi
      ? computeBreakEven(parsedBody.simulasi)
      : undefined;

    const existing = await getReportWithCompetitors(id);
    if (!existing) {
      return NextResponse.json({ error: "Laporan tidak ditemukan" }, { status: 404 });
    }

    const { report } = existing;

    if (!simulasiResult && report.ai_advice && sameBusinessPlan(report.business_plan, parsedPlan)) {
      return NextResponse.json({
        available: true,
        provider: "cache",
        cached: true,
        advice: report.ai_advice,
      });
    }

    const supabase = getSupabaseAdmin();
    const ipHash = hashIp(getClientIp(request));
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const rateLimit = Number(process.env.AI_RATE_LIMIT_PER_HOUR ?? 10);

    const { count, error: countError } = await supabase
      .from("ai_usage")
      .select("*", { count: "exact", head: true })
      .eq("ip_hash", ipHash)
      .gte("created_at", oneHourAgo);

    if (countError) {
      throw new Error(`Failed to check AI rate limit: ${countError.message}`);
    }

    if ((count ?? 0) >= rateLimit) {
      return NextResponse.json(
        { error: `Batas pemakaian AI tercapai (maks ${rateLimit} kali/jam).` },
        { status: 429 },
      );
    }

    const { error: usageError } = await supabase.from("ai_usage").insert({ ip_hash: ipHash });
    if (usageError) {
      throw new Error(`Failed to record AI usage: ${usageError.message}`);
    }

    const effectivePlan = parsedPlan ?? report.business_plan ?? undefined;
    const publicScores = stripRawPois(report.scores);
    const aiPayload = buildAiPayload(report.address, publicScores, effectivePlan, simulasiResult);
    const result = await generateBusinessAdvice(aiPayload);

    if (result.available && !simulasiResult) {
      await supabase
        .from("reports")
        .update({
          ai_advice: result.advice,
          business_plan: effectivePlan ?? null,
        })
        .eq("id", id);
    }

    return NextResponse.json({
      available: result.available,
      provider: result.provider,
      cached: false,
      advice: result.advice,
      error: result.available ? undefined : result.error,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
