import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api/http";
import { fetchOverpassPois, loadDemoSnapshot, OverpassError } from "@/lib/osm";
import { isWithinIndonesia, loadCalibration, scoreLocation, type RawPoi } from "@/lib/scoring";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { stripRawPois, type StoredScoresPayload } from "@/lib/supabase/reports";

const AnalyzeBodySchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  radiusKm: z.union([z.literal(0.5), z.literal(1), z.literal(2)]),
  address: z.string().trim().max(250).optional(),
  businessPlan: z
    .object({
      jenis: z.string().trim().max(100).optional(),
      modal: z.number().nonnegative().optional(),
      target: z.string().trim().max(100).optional(),
    })
    .optional(),
});

const CACHE_TTL_DAYS = 7;

function buildCacheKey(lat: number, lng: number, radiusKm: number): string {
  return `${lat.toFixed(3)},${lng.toFixed(3)},${radiusKm}`;
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  try {
    const body: unknown = await request.json();
    const input = AnalyzeBodySchema.parse(body);

    if (!isWithinIndonesia(input.lat, input.lng)) {
      return NextResponse.json({ error: "Lokasi di luar wilayah Indonesia" }, { status: 422 });
    }

    const supabase = getSupabaseAdmin();
    const cacheKey = buildCacheKey(input.lat, input.lng, input.radiusKm);
    const nowIso = new Date().toISOString();

    let pois: RawPoi[] = [];
    let dataSource: "cache" | "overpass" | "snapshot" = "overpass";
    let snapshotName: string | undefined;

    const { data: cached } = await supabase
      .from("overpass_cache")
      .select("payload, expires_at")
      .eq("key", cacheKey)
      .gt("expires_at", nowIso)
      .maybeSingle<{ payload: RawPoi[]; expires_at: string }>();

    if (cached && Array.isArray(cached.payload)) {
      pois = cached.payload;
      dataSource = "cache";
    } else {
      try {
        const overpass = await fetchOverpassPois(input.lat, input.lng, input.radiusKm);
        pois = overpass.pois;
        dataSource = "overpass";

        const expiresAt = new Date(Date.now() + CACHE_TTL_DAYS * 24 * 60 * 60 * 1000).toISOString();

        await supabase.from("overpass_cache").upsert(
          {
            key: cacheKey,
            payload: pois,
            expires_at: expiresAt,
          },
          { onConflict: "key" },
        );
      } catch (err) {
        if (!(err instanceof OverpassError)) {
          throw err;
        }

        const snapshot = loadDemoSnapshot(input.lat, input.lng, input.radiusKm);
        if (!snapshot) {
          return NextResponse.json(
            {
              error: "Gagal mengambil data OpenStreetMap dan snapshot tidak tersedia",
              details: err.errors,
            },
            { status: 502 },
          );
        }

        pois = snapshot.pois;
        dataSource = "snapshot";
        snapshotName = snapshot.snapshotName;
      }
    }

    const scores = scoreLocation({
      point: { lat: input.lat, lng: input.lng },
      radiusKm: input.radiusKm,
      pois,
      calibration: loadCalibration(),
    });

    const reportId = crypto.randomBytes(8).toString("hex");
    const storedScores: StoredScoresPayload = {
      ...scores,
      rawPois: pois,
    };

    const { error: insertError } = await supabase.from("reports").insert({
      id: reportId,
      lat: input.lat,
      lng: input.lng,
      radius_km: input.radiusKm,
      address: input.address ?? null,
      scores: storedScores,
      business_plan: input.businessPlan ?? null,
      ai_advice: null,
    });

    if (insertError) {
      throw new Error(`Failed to save report: ${insertError.message}`);
    }

    return NextResponse.json(
      {
        reportId,
        dataSource,
        snapshotName: snapshotName ?? null,
        scores: stripRawPois(storedScores),
      },
      { status: 201 },
    );
  } catch (error) {
    return handleApiError(error);
  }
}
