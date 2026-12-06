import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api/http";
import { BreakEvenInputSchema, computeBreakEven } from "@/lib/finance/breakEven";

export async function POST(request: NextRequest): Promise<NextResponse> {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Format JSON tidak valid" }, { status: 400 });
    }

    const input = BreakEvenInputSchema.parse(body);
    const result = computeBreakEven(input);
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
