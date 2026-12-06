import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api/http";
import { BUSINESS_CATEGORIES, isWithinIndonesia } from "@/lib/scoring";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import {
  getReportWithCompetitors,
  rescoreAndSaveReport,
  type ManualCompetitorRow,
} from "@/lib/supabase/reports";

const AddCompetitorSchema = z.object({
  category: z.enum(BUSINESS_CATEGORIES as [string, ...string[]]),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  name: z.string().trim().min(1, "Nama usaha wajib diisi").max(100),
});

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    const { id } = await context.params;
    const data = await getReportWithCompetitors(id);

    if (!data) {
      return NextResponse.json({ error: "Laporan tidak ditemukan" }, { status: 404 });
    }

    return NextResponse.json({ manualCompetitors: data.manualCompetitors });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    const { id } = await context.params;
    const body: unknown = await request.json();
    const input = AddCompetitorSchema.parse(body);

    if (!isWithinIndonesia(input.lat, input.lng)) {
      return NextResponse.json({ error: "Lokasi di luar wilayah Indonesia" }, { status: 422 });
    }

    const existing = await getReportWithCompetitors(id);
    if (!existing) {
      return NextResponse.json({ error: "Laporan tidak ditemukan" }, { status: 404 });
    }

    const supabase = getSupabaseAdmin();
    const { data: inserted, error: insertError } = await supabase
      .from("manual_competitors")
      .insert({
        report_id: id,
        category: input.category,
        lat: input.lat,
        lng: input.lng,
        name: input.name,
      })
      .select("*")
      .single<ManualCompetitorRow>();

    if (insertError || !inserted) {
      throw new Error(`Failed to add manual competitor: ${insertError?.message ?? "unknown"}`);
    }

    const updatedCompetitors = [...existing.manualCompetitors, inserted];
    const scores = await rescoreAndSaveReport(existing.report, updatedCompetitors);

    return NextResponse.json(
      {
        competitor: inserted,
        scores,
      },
      { status: 201 },
    );
  } catch (error) {
    return handleApiError(error);
  }
}
