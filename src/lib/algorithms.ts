import {
  type AvailabilityStatus,
  type ConfidenceLabel,
  GPS_RULES,
  type GpsZone,
  type Line2Mode,
  MENZA_COORDS,
  QUEUE_STAGES,
  type QueueStage,
  USER_LEVELS,
} from "./constants";

const EARTH_RADIUS_M = 6_371_000;

export function haversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_M * c);
}

export type GpsClassification =
  | {
      allowed: true;
      zone: GpsZone;
      distanceMeters: number;
      accuracyMeters: number;
      weightMultiplier: number;
    }
  | {
      allowed: false;
      reason: "accuracy_too_low" | "outside_campus";
      distanceMeters: number;
      accuracyMeters: number;
    };

export function classifyGpsZone(
  lat: number,
  lng: number,
  accuracyMeters: number
): GpsClassification {
  const distanceMeters = haversineMeters(
    lat,
    lng,
    MENZA_COORDS.lat,
    MENZA_COORDS.lng
  );
  const cleanAccuracy = Math.max(0, Math.round(accuracyMeters));

  if (cleanAccuracy > GPS_RULES.MAX_ACCURACY_M) {
    return {
      allowed: false,
      reason: "accuracy_too_low",
      distanceMeters,
      accuracyMeters: cleanAccuracy,
    };
  }

  if (distanceMeters <= GPS_RULES.MENZA_RADIUS_M) {
    return {
      allowed: true,
      zone: "menza",
      distanceMeters,
      accuracyMeters: cleanAccuracy,
      weightMultiplier: GPS_RULES.MENZA_WEIGHT_MULTIPLIER,
    };
  }

  if (distanceMeters <= GPS_RULES.DOM_RADIUS_M) {
    return {
      allowed: true,
      zone: "dom",
      distanceMeters,
      accuracyMeters: cleanAccuracy,
      weightMultiplier: GPS_RULES.DOM_WEIGHT_MULTIPLIER,
    };
  }

  return {
    allowed: false,
    reason: "outside_campus",
    distanceMeters,
    accuracyMeters: cleanAccuracy,
  };
}

export interface RawCrowdReport {
  queue_stage: number;
  line_2_mode?: Line2Mode | null;
  effective_weight: number;
  created_at: string;
}

export interface ComputedCrowdState {
  current_stage: QueueStage;
  line_2_mode: Line2Mode | null;
  wait_min_low: number;
  wait_min_high: number;
  confidence_label: ConfidenceLabel;
  confidence_score: number;
  recent_report_count: number;
  is_live: boolean;
  last_report_at: string | null;
}

const CROWD_WINDOW_MINUTES = 45;
const CROWD_DECAY_LAMBDA = 0.055; // half-life ~12.6 min

export function computeLiveCrowdState(
  reports: RawCrowdReport[],
  now: Date,
  fallbackStage: number,
  isLine2: boolean
): ComputedCrowdState {
  const nowMs = now.getTime();
  const active = reports
    .map((r) => {
      const ageMin = Math.max(0, (nowMs - new Date(r.created_at).getTime()) / 60_000);
      const decayedWeight =
        Number(r.effective_weight) * Math.exp(-CROWD_DECAY_LAMBDA * ageMin);
      return { ...r, ageMin, decayedWeight };
    })
    .filter((r) => r.ageMin <= CROWD_WINDOW_MINUTES && r.decayedWeight > 0.02);

  if (active.length === 0) {
    const clampedStage = Math.min(3, Math.max(0, Math.round(fallbackStage))) as QueueStage;
    const meta = QUEUE_STAGES[clampedStage];
    return {
      current_stage: clampedStage,
      line_2_mode: isLine2 ? "closed" : null,
      wait_min_low: meta.waitLow,
      wait_min_high: meta.waitHigh,
      confidence_label: "estimate",
      confidence_score: 0,
      recent_report_count: 0,
      is_live: false,
      last_report_at: null,
    };
  }

  // Weighted median of queue_stage (resistant to single outlier/troll)
  const sorted = [...active].sort((a, b) => a.queue_stage - b.queue_stage);
  const totalWeight = sorted.reduce((acc, r) => acc + r.decayedWeight, 0);
  const half = totalWeight / 2;
  let running = 0;
  let medianStage: QueueStage = 0;
  for (const r of sorted) {
    running += r.decayedWeight;
    if (running >= half) {
      medianStage = Math.min(3, Math.max(0, Math.round(r.queue_stage))) as QueueStage;
      break;
    }
  }

  // Line 2 mode consensus (weighted plurality)
  let resolvedLine2Mode: Line2Mode | null = null;
  if (isLine2) {
    const modeWeights: Record<Line2Mode, number> = {
      closed: 0,
      orders: 0,
      both_open: 0,
    };
    for (const r of active) {
      if (r.line_2_mode && r.line_2_mode in modeWeights) {
        modeWeights[r.line_2_mode] += r.decayedWeight;
      }
    }
    resolvedLine2Mode = (Object.entries(modeWeights).sort(
      (a, b) => b[1] - a[1]
    )[0]?.[0] ?? "closed") as Line2Mode;
  }

  const effectiveStage: QueueStage =
    isLine2 && resolvedLine2Mode === "closed" ? 0 : medianStage;
  const meta = QUEUE_STAGES[effectiveStage];

  let confidenceLabel: ConfidenceLabel = "low";
  if (totalWeight >= 2.0) confidenceLabel = "high";
  else if (totalWeight >= 0.9) confidenceLabel = "medium";

  const confidenceScore = Math.min(100, Math.round((totalWeight / 3.0) * 100));
  const latest = active.reduce((acc, r) =>
    new Date(r.created_at).getTime() > new Date(acc.created_at).getTime() ? r : acc
  );

  return {
    current_stage: effectiveStage,
    line_2_mode: resolvedLine2Mode,
    wait_min_low: meta.waitLow,
    wait_min_high: meta.waitHigh,
    confidence_label: confidenceLabel,
    confidence_score: Math.max(15, confidenceScore),
    recent_report_count: active.length,
    is_live: true,
    last_report_at: latest.created_at,
  };
}

export interface RawDishVote {
  user_id: string;
  vote: "available" | "low" | "sold_out";
  effective_weight: number;
  created_at: string;
}

export interface ComputedDishAvailability {
  availability_status: AvailabilityStatus;
  confidence_score: number;
  available_votes: number;
  low_votes: number;
  sold_out_votes: number;
  last_confirmed_at: string | null;
}

const DISH_VOTE_DECAY_LAMBDA = 0.0154; // half-life ~45 min
export const SOLD_OUT_MIN_USERS = 5;
export const SOLD_OUT_MIN_WEIGHT = 4.5;
export const CROWDSOURCED_CONFIRM_MIN_USERS = 3;
export const CROWDSOURCED_CONFIRM_MIN_WEIGHT = 2.5;

export function computeDishAvailability(
  source: "official" | "crowdsourced" | "permanent_order",
  votes: RawDishVote[],
  now: Date,
  weekdayPrior = 0
): ComputedDishAvailability {
  const nowMs = now.getTime();

  // Keep latest vote per user so one user can update their mind without double-counting
  const latestByUser = new Map<string, RawDishVote>();
  for (const v of votes) {
    const prev = latestByUser.get(v.user_id);
    if (!prev || new Date(v.created_at).getTime() > new Date(prev.created_at).getTime()) {
      latestByUser.set(v.user_id, v);
    }
  }

  const deduped = Array.from(latestByUser.values());

  let availWeight =
    source === "official"
      ? 1.5
      : source === "permanent_order"
        ? 1.8
        : Math.min(0.6, Math.max(0, weekdayPrior));
  let lowWeight = 0;
  let soldOutWeight = 0;

  let availCount = 0;
  let lowCount = 0;
  let soldOutCount = 0;
  let lastConfirmedAt: string | null = null;

  for (const v of deduped) {
    const ageMin = Math.max(0, (nowMs - new Date(v.created_at).getTime()) / 60_000);
    const w = Number(v.effective_weight) * Math.exp(-DISH_VOTE_DECAY_LAMBDA * ageMin);
    if (v.vote === "available") {
      availWeight += w;
      availCount += 1;
      if (!lastConfirmedAt || new Date(v.created_at) > new Date(lastConfirmedAt)) {
        lastConfirmedAt = v.created_at;
      }
    } else if (v.vote === "low") {
      lowWeight += w;
      lowCount += 1;
    } else if (v.vote === "sold_out") {
      soldOutWeight += w;
      soldOutCount += 1;
    }
  }

  // Anti-troll quorum:
  // - sold_out: requires >= 5 distinct users AND >= 4.5 weighted votes
  // - crowdsourced (off-menu / cakes / fruit): stays "unconfirmed" until >= 3 distinct users confirm
  let status: AvailabilityStatus = "available";
  if (
    soldOutCount >= SOLD_OUT_MIN_USERS &&
    soldOutWeight >= SOLD_OUT_MIN_WEIGHT &&
    soldOutWeight > availWeight * 0.9
  ) {
    status = "sold_out";
  } else if (
    (lowWeight >= 1.2 && lowWeight >= availWeight * 0.45) ||
    (soldOutCount >= 2 && soldOutWeight >= 1.8 && soldOutWeight >= availWeight * 0.5)
  ) {
    status = "low";
  } else if (
    source === "crowdsourced" &&
    (availCount < CROWDSOURCED_CONFIRM_MIN_USERS ||
      availWeight < CROWDSOURCED_CONFIRM_MIN_WEIGHT)
  ) {
    status = "unconfirmed";
  } else {
    status = "available";
  }

  // Confidence score 0-100 reflects certainty of the *current* status
  let confidenceScore: number;
  if (status === "sold_out") {
    confidenceScore = Math.min(99, Math.round(60 + soldOutWeight * 7));
  } else if (status === "low") {
    confidenceScore = Math.min(95, Math.round(45 + (lowWeight + soldOutWeight * 0.6) * 16));
  } else if (status === "unconfirmed") {
    confidenceScore = Math.min(
      65,
      Math.max(20, Math.round(18 + availWeight * 16 + weekdayPrior * 25))
    );
  } else {
    const base = source === "official" ? 68 : source === "permanent_order" ? 78 : 52;
    const netPositive = Math.max(0, availWeight - soldOutWeight * 0.5);
    confidenceScore = Math.min(99, Math.max(25, Math.round(base + netPositive * 10)));
  }

  return {
    availability_status: status,
    confidence_score: confidenceScore,
    available_votes: availCount,
    low_votes: lowCount,
    sold_out_votes: soldOutCount,
    last_confirmed_at: lastConfirmedAt,
  };
}

export function evaluateTrustUpdate(
  reportedStage: number,
  consensusStage: number,
  currentTrust: number
): { nextTrust: number; matched: boolean } {
  const diff = Math.abs(reportedStage - consensusStage);
  if (diff <= 1) {
    return {
      nextTrust: Number(Math.min(2.0, currentTrust + 0.04).toFixed(2)),
      matched: true,
    };
  }
  return {
    nextTrust: Number(Math.max(0.1, currentTrust - 0.15).toFixed(2)),
    matched: false,
  };
}

export function getUserLevel(pointsTotal: number) {
  let current: (typeof USER_LEVELS)[number] = USER_LEVELS[0];
  let next: (typeof USER_LEVELS)[number] | null = USER_LEVELS[1] ?? null;

  for (let i = 0; i < USER_LEVELS.length; i++) {
    if (pointsTotal >= USER_LEVELS[i].minPoints) {
      current = USER_LEVELS[i];
      next = USER_LEVELS[i + 1] ?? null;
    }
  }

  const progressPct = next
    ? Math.min(
        100,
        Math.round(
          ((pointsTotal - current.minPoints) / (next.minPoints - current.minPoints)) *
            100
        )
      )
    : 100;

  return {
    ...current,
    nextLevel: next,
    progressPct,
  };
}

export function slugifyDishName(name: string): string {
  return name
    .toLowerCase()
    .replaceAll("č", "c")
    .replaceAll("ć", "c")
    .replaceAll("ž", "z")
    .replaceAll("š", "s")
    .replaceAll("đ", "d")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 72);
}
