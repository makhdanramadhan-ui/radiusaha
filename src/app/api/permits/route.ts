import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api/http";
import { getPermitsByCategory } from "@/lib/permits/permits";

export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    const kategori = request.nextUrl.searchParams.get("kategori")?.trim() ?? "";
    const items = getPermitsByCategory(kategori);

    if (!items) {
      return NextResponse.json({ error: "Kategori izin tidak ditemukan" }, { status: 404 });
    }

    return NextResponse.json({ kategori, items }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
