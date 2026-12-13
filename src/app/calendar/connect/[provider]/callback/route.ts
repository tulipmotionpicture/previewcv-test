import { NextRequest, NextResponse } from "next/server";
import config from "@/config";

/**
 * GET /calendar/connect/{google|microsoft}/callback - where Google or Microsoft send people back
 * after they allow PreviewCV to use their calendar. This is the address registered in those apps.
 * The answer is passed to the backend server-to-server, and the person goes back to the page they
 * came from; the backend's address is never shown.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  const back = new URL("/recruiter/dashboard?tab=interviews", request.nextUrl.origin);
  if (provider !== "google" && provider !== "microsoft") {
    back.searchParams.set("calendar", "error");
    return NextResponse.redirect(back);
  }
  try {
    const res = await fetch(
      `${config.api.baseUrl}/api/v1/calendar/oauth/${provider}/callback${request.nextUrl.search}`,
      { redirect: "manual", cache: "no-store" },
    );
    const location = res.headers.get("location");
    if (location) return NextResponse.redirect(location, 302);
  } catch {
    // fall through to the error below
  }
  back.searchParams.set("calendar", "error");
  return NextResponse.redirect(back);
}
