import { NextRequest, NextResponse } from "next/server";
import config from "@/config";

/**
 * GET /calendar/{token}.ics - an interviewer's private calendar feed, served from PreviewCV's own
 * address (the backend's address is never shown). Calendar apps poll this every few hours.
 */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  if (!/^[A-Za-z0-9_-]{20,64}\.ics$/.test(file)) {
    return new NextResponse("Not found", { status: 404 });
  }
  let res: Response;
  try {
    res = await fetch(`${config.api.baseUrl}/api/v1/calendar/${file}`, { cache: "no-store" });
  } catch {
    return new NextResponse("Calendar temporarily unavailable", { status: 503, headers: { "Retry-After": "300" } });
  }
  if (!res.ok) {
    return new NextResponse(res.status === 404 ? "Not found" : "Calendar temporarily unavailable", {
      status: res.status === 404 ? 404 : 503,
    });
  }
  return new NextResponse(await res.text(), {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="previewcv-interviews.ics"',
      "Cache-Control": "private, max-age=300",
      "X-Robots-Tag": "noindex",
    },
  });
}
