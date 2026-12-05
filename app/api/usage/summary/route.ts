import { NextRequest, NextResponse } from "next/server";
import { usageApiResult } from "@/lib/usage";

export function GET(request: NextRequest) {
  const result = usageApiResult(request.nextUrl.searchParams, true);
  return NextResponse.json(result.body, { status: result.status });
}
