import { NextResponse } from "next/server";
import { z } from "zod";
import { classifyGpsZone } from "@/lib/algorithms";
import { MENZA_COORDS } from "@/lib/constants";
import { ensureUserProfile, recordCheckInDeduped } from "@/lib/server/points";
import { checkRateLimit, getClientIp } from "@/lib/server/rateLimit";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/server";
import { verifyTurnstileToken } from "@/lib/turnstile";

const CheckInSchema = z.object({
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  accuracy: z.number().min(0).max(10000).optional(),
  devSimulate: z.boolean().optional(),
  turnstileToken: z.string().nullable().optional(),
});

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const rl = checkRateLimit(`checkin:${ip}`, 10, 10 * 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: `Previše provjera lokacije. Pokušaj za ${rl.retryAfterSec} s.` },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
      );
    }

    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Sesija nije aktivna. Osvježi stranicu." },
        { status: 401 }
      );
    }

    const admin = createSupabaseAdminClient();
    if (!admin) {
      return NextResponse.json(
        { error: "Server nije spojen na Supabase (nedostaje SUPABASE_SERVICE_ROLE_KEY)." },
        { status: 503 }
      );
    }

    const body = CheckInSchema.safeParse(await request.json());
    if (!body.success) {
      return NextResponse.json({ error: "Neispravni GPS podaci." }, { status: 400 });
    }

    const turnstile = await verifyTurnstileToken(body.data.turnstileToken, ip);
    if (!turnstile.ok) {
      return NextResponse.json({ error: turnstile.error }, { status: 403 });
    }

    const allowDevBypass =
      process.env.NODE_ENV !== "production" &&
      process.env.NEXT_PUBLIC_DEV_BYPASS_GPS === "true" &&
      body.data.devSimulate === true;

    const lat = allowDevBypass ? MENZA_COORDS.lat : body.data.lat;
    const lng = allowDevBypass ? MENZA_COORDS.lng : body.data.lng;
    const accuracy = allowDevBypass ? 15 : (body.data.accuracy ?? 999);

    if (lat === undefined || lng === undefined) {
      return NextResponse.json(
        { error: "Potrebna je dozvola za GPS lokaciju." },
        { status: 400 }
      );
    }

    const gps = classifyGpsZone(lat, lng, accuracy);
    if (!gps.allowed) {
      const msg =
        gps.reason === "accuracy_too_low"
          ? `GPS signal je preslab (±${gps.accuracyMeters} m). Pokušaj ponovno blizu prozora ili ulaza.`
          : `Udaljen si ~${gps.distanceMeters} m od menze. Prijava je moguća samo u krugu menze i studentskog doma.`;
      return NextResponse.json({ error: msg, gps }, { status: 403 });
    }

    await ensureUserProfile(admin, user);

    const { expiresAt } = await recordCheckInDeduped(admin, user.id, gps);

    return NextResponse.json({
      ok: true,
      zone: gps.zone,
      distanceMeters: gps.distanceMeters,
      expiresAt,
    });
  } catch (err) {
    console.error("POST /api/checkin failed:", err);
    return NextResponse.json(
      { error: "Greška pri provjeri lokacije." },
      { status: 500 }
    );
  }
}
