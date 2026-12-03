import { NextResponse } from "next/server";
import { sanitizeSafeRedirectPath } from "@/lib/sanitize";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const errorCode = searchParams.get("error_code");
  const safeNext = sanitizeSafeRedirectPath(searchParams.get("next"), "/profil");

  if (errorCode) {
    return NextResponse.redirect(
      `${origin}${safeNext}?auth_error=${encodeURIComponent(errorCode)}`
    );
  }

  if (code) {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.exchangeCodeForSession(code);
  }

  return NextResponse.redirect(`${origin}${safeNext}`);
}
