import { NextResponse } from "next/server";
import { z } from "zod";
import { classifyGpsZone } from "@/lib/algorithms";
import { GPS_RULES, MENZA_COORDS } from "@/lib/constants";
import { ensureUserProfile } from "@/lib/server/points";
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

    const turnstile = await verifyTurnstileToken(body.data.turnstileToken);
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

    const expiresAt = new Date(
      Date.now() + GPS_RULES.CHECKIN_WINDOW_HOURS * 3_600_000
    ).toISOString();

    await admin.from("check_ins").insert({
      user_id: user.id,
      gps_zone: gps.zone,
      distance_m: gps.distanceMeters,
      accuracy_m: gps.accuracyMeters,
      expires_at: expiresAt,
    });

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
