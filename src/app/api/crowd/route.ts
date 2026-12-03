import { NextResponse } from "next/server";
import { z } from "zod";
import {
  classifyGpsZone,
  computeLiveCrowdState,
  evaluateTrustUpdate,
} from "@/lib/algorithms";
import {
  COOLDOWN_MINUTES,
  MENZA_COORDS,
  POINTS,
} from "@/lib/constants";
import {
  DEFAULT_SCHEDULE_RULES,
  getZagrebParts,
  resolveScheduleStatus,
  type ScheduleRuleRow,
} from "@/lib/schedule";
import {
  awardPointsWithCap,
  ensureUserProfile,
  recordCheckInDeduped,
} from "@/lib/server/points";
import { checkRateLimit, getClientIp } from "@/lib/server/rateLimit";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/server";
import { verifyTurnstileToken } from "@/lib/turnstile";

const CrowdReportSchema = z.object({
  line_code: z.enum(["line_1", "line_2"]),
  queue_stage: z.number().int().min(0).max(3),
  line_2_mode: z.enum(["closed", "orders", "both_open"]).nullable().optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  accuracy: z.number().min(0).max(10000).optional(),
  devSimulate: z.boolean().optional(),
  turnstileToken: z.string().nullable().optional(),
});

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const ipRl = checkRateLimit(`crowd-ip:${ip}`, 6, 15 * 60_000);
    if (!ipRl.allowed) {
      return NextResponse.json(
        { error: "Previše prijava gužve s ove mreže. Pokušaj ponovno za par minuta." },
        { status: 429, headers: { "Retry-After": String(ipRl.retryAfterSec) } }
      );
    }

    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Sesija nije pronađena. Osvježi stranicu." },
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

    const parsed = CrowdReportSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Neispravni podaci prijave." }, { status: 400 });
    }

    const { line_code, queue_stage, line_2_mode, devSimulate, turnstileToken } =
      parsed.data;

    const turnstile = await verifyTurnstileToken(turnstileToken, ip);
    if (!turnstile.ok) {
      return NextResponse.json({ error: turnstile.error }, { status: 403 });
    }

    const allowDevBypass =
      process.env.NODE_ENV !== "production" &&
      process.env.NEXT_PUBLIC_DEV_BYPASS_GPS === "true" &&
      devSimulate === true;

    const lat = allowDevBypass ? MENZA_COORDS.lat : parsed.data.lat;
    const lng = allowDevBypass ? MENZA_COORDS.lng : parsed.data.lng;
    const accuracy = allowDevBypass ? 15 : (parsed.data.accuracy ?? 999);

    if (lat === undefined || lng === undefined) {
      return NextResponse.json(
        { error: "Za prijavu gužve potrebna je GPS lokacija." },
        { status: 400 }
      );
    }

    const gps = classifyGpsZone(lat, lng, accuracy);
    if (!gps.allowed) {
      const msg =
        gps.reason === "accuracy_too_low"
          ? `GPS signal je preneprecizan (±${gps.accuracyMeters} m). Pokušaj ponovno.`
          : `Udaljen si ~${gps.distanceMeters} m od menze. Prijava je moguća samo u krugu menze i doma.`;
      return NextResponse.json({ error: msg, gps }, { status: 403 });
    }

    const profile = await ensureUserProfile(admin, user);
    const now = new Date();

    // Reject crowd reports when the menza is currently closed
    const { data: scheduleRows } = await admin
      .from("schedule_rules")
      .select("day_type, override_date, open_time, close_time, windows, note, is_closed");
    const schedule = resolveScheduleStatus(
      (scheduleRows as ScheduleRuleRow[] | null) ?? DEFAULT_SCHEDULE_RULES,
      now
    );
    if (!schedule.isOpen) {
      return NextResponse.json(
        {
          error: `Menza je trenutno zatvorena (radno vrijeme danas: ${schedule.openTime}–${schedule.closeTime}).`,
        },
        { status: 403 }
      );
    }

    // Enforce per-line cooldown
    const cooldownSince = new Date(
      now.getTime() - COOLDOWN_MINUTES.CROWD_REPORT * 60_000
    ).toISOString();

    const { data: recentOwn } = await admin
      .from("crowd_reports")
      .select("id, created_at")
      .eq("user_id", user.id)
      .eq("line_code", line_code)
      .gte("created_at", cooldownSince)
      .limit(1)
      .maybeSingle();

    if (recentOwn) {
      const elapsedMin = Math.floor(
        (now.getTime() - new Date(recentOwn.created_at).getTime()) / 60_000
      );
      const left = Math.max(1, COOLDOWN_MINUTES.CROWD_REPORT - elapsedMin);
      return NextResponse.json(
        { error: `Već si prijavio ovu liniju. Možeš ponovno za ${left} min.` },
        { status: 429 }
      );
    }

    const trustScore = Number(profile?.trust_score ?? 1.0);
    const effectiveWeight = Number((trustScore * gps.weightMultiplier).toFixed(3));
    const resolvedStage =
      line_code === "line_2" && line_2_mode === "closed" ? 0 : queue_stage;

    // Fetch existing reports in last 45 min BEFORE inserting so we can evaluate consensus
    const window45Iso = new Date(now.getTime() - 45 * 60_000).toISOString();
    const window25Iso = new Date(now.getTime() - 25 * 60_000).toISOString();

    const { data: existingReports } = await admin
      .from("crowd_reports")
      .select("id, user_id, line_code, line_2_mode, queue_stage, effective_weight, consensus_evaluated, created_at")
      .eq("line_code", line_code)
      .gte("created_at", window45Iso)
      .order("created_at", { ascending: false });

    const peerRecent25 = (existingReports ?? []).filter(
      (r) => r.user_id !== user.id && r.created_at >= window25Iso
    );

    const { data: inserted, error: insertErr } = await admin
      .from("crowd_reports")
      .insert({
        user_id: user.id,
        line_code,
        line_2_mode: line_code === "line_2" ? (line_2_mode ?? "orders") : null,
        queue_stage: resolvedStage,
        gps_zone: gps.zone,
        effective_weight: effectiveWeight,
        consensus_evaluated: peerRecent25.length >= 1,
      })
      .select("*")
      .single();

    if (insertErr || !inserted) {
      throw insertErr ?? new Error("Insert crowd_reports failed");
    }

    // Refresh 45-minute check-in window (deduped within 10 min)
    await recordCheckInDeduped(admin, user.id, gps, now);

    // Consensus & anti-troll trust evaluation + points
    let pointsAwarded = 0;
    let statusMessage = "Prijava zabilježena!";

    if (peerRecent25.length >= 1) {
      const priorState = computeLiveCrowdState(
        peerRecent25,
        now,
        resolvedStage,
        line_code === "line_2"
      );
      const { nextTrust, matched } = evaluateTrustUpdate(
        resolvedStage,
        priorState.current_stage,
        trustScore
      );

      await admin
        .from("crowd_reports")
        .update({ consensus_evaluated: true, consensus_matched: matched })
        .eq("id", inserted.id);

      await admin
        .from("profiles")
        .update({
          trust_score: nextTrust,
          reports_total: (profile?.reports_total ?? 0) + 1,
          reports_accurate: (profile?.reports_accurate ?? 0) + (matched ? 1 : 0),
          updated_at: now.toISOString(),
        })
        .eq("id", user.id);

      if (matched) {
        pointsAwarded = await awardPointsWithCap(
          admin,
          user.id,
          "crowd_consensus",
          POINTS.CROWD_CONSENSUS,
          inserted.id
        );
        statusMessage =
          pointsAwarded > 0
            ? `Hvala! Prijava potvrđena (+${pointsAwarded} bodova).`
            : "Hvala! Prijava zabilježena.";

        // If the single previous reporter was waiting for first-in-slot confirmation, reward them!
        const firstUnrewarded = peerRecent25.find((r) => !r.consensus_evaluated);
        if (firstUnrewarded) {
          await admin
            .from("crowd_reports")
            .update({ consensus_evaluated: true, consensus_matched: true })
            .eq("id", firstUnrewarded.id);
          await awardPointsWithCap(
            admin,
            firstUnrewarded.user_id,
            "first_report_slot",
            POINTS.FIRST_IN_SLOT_BONUS,
            firstUnrewarded.id
          );
          const { data: firstProf } = await admin
            .from("profiles")
            .select("reports_accurate, trust_score")
            .eq("id", firstUnrewarded.user_id)
            .single();
          if (firstProf) {
            await admin
              .from("profiles")
              .update({
                reports_accurate: (firstProf.reports_accurate ?? 0) + 1,
                trust_score: Math.min(2.0, Number(firstProf.trust_score ?? 1) + 0.04),
              })
              .eq("id", firstUnrewarded.user_id);
          }
        }
      }
    } else {
      // First report in this window — count report; points arrive once another student confirms
      await admin
        .from("profiles")
        .update({
          reports_total: (profile?.reports_total ?? 0) + 1,
          updated_at: now.toISOString(),
        })
        .eq("id", user.id);
      statusMessage =
        "Prvi si prijavio u ovom terminu! Bonus +15 bodova stiže čim još netko potvrdi.";
    }

    // Recompute & publish live_line_state (triggers Realtime!)
    const z = getZagrebParts(now);
    const { data: hist } = await admin
      .from("historical_crowd_profile")
      .select("avg_stage")
      .eq("day_of_week", z.dayOfWeek)
      .eq("slot_15m", z.slot15m)
      .eq("line_code", line_code)
      .maybeSingle();

    const updatedState = computeLiveCrowdState(
      [...(existingReports ?? []), inserted],
      now,
      Number(hist?.avg_stage ?? (line_code === "line_1" ? 1 : 0)),
      line_code === "line_2"
    );

    await admin.from("live_line_state").upsert({
      line_code,
      ...updatedState,
      updated_at: now.toISOString(),
    });

    return NextResponse.json({
      ok: true,
      message: statusMessage,
      pointsAwarded,
      gpsZone: gps.zone,
      lineState: { line_code, ...updatedState },
    });
  } catch (err) {
    console.error("POST /api/crowd failed:", err);
    return NextResponse.json(
      { error: "Nije moguće spremiti prijavu gužve." },
      { status: 500 }
    );
  }
}
