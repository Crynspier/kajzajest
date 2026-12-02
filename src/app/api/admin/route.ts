import { NextResponse } from "next/server";
import { z } from "zod";
import { slugifyDishName } from "@/lib/algorithms";
import { getZagrebParts } from "@/lib/schedule";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

async function requireAdmin() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Nisi prijavljen.", status: 401 as const };

  const admin = createSupabaseAdminClient();
  if (!admin) return { error: "Nedostaje SUPABASE_SERVICE_ROLE_KEY.", status: 503 as const };

  const { data: profile } = await admin
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (profile?.role !== "admin") {
    return { error: "Pristup dozvoljen samo administratoru.", status: 403 as const };
  }

  return { admin, user };
}

export async function GET() {
  const auth = await requireAdmin();
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { zagrebDate } = getZagrebParts(new Date());
  const [schedules, todayMenu, uncurated, lowTrust] = await Promise.all([
    auth.admin.from("schedule_rules").select("*").order("day_type"),
    auth.admin
      .from("daily_menu_entries")
      .select("id, meal_period, menu_group, source, availability_status, confidence_score, dish:dish_catalog(id, name, category)")
      .eq("menu_date", zagrebDate)
      .order("meal_period"),
    auth.admin
      .from("dish_catalog")
      .select("id, slug, name, category, created_at")
      .eq("is_curated", false)
      .order("created_at", { ascending: false })
      .limit(30),
    auth.admin
      .from("profiles")
      .select("id, handle, display_name, trust_score, reports_total, reports_accurate")
      .lt("trust_score", 0.65)
      .order("trust_score", { ascending: true })
      .limit(20),
  ]);

  return NextResponse.json({
    zagrebDate,
    schedules: schedules.data ?? [],
    todayMenu: todayMenu.data ?? [],
    uncuratedDishes: uncurated.data ?? [],
    lowTrustProfiles: lowTrust.data ?? [],
  });
}

const AdminActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("add_daily_dish"),
    name: z.string().trim().min(2).max(80),
    category: z.enum(["soup", "main", "side", "salad", "dessert", "fruit", "bakery", "extra"]),
    meal_period: z.enum(["breakfast", "lunch", "dinner", "orders", "all_day"]),
    menu_group: z.string().trim().max(40).optional(),
  }),
  z.object({
    action: z.literal("delete_daily_entry"),
    entry_id: z.string().uuid(),
  }),
  z.object({
    action: z.literal("promote_dish"),
    dish_id: z.string().uuid(),
  }),
  z.object({
    action: z.literal("update_schedule_override"),
    override_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    is_closed: z.boolean(),
    open_time: z.string().regex(/^\d{2}:\d{2}$/),
    close_time: z.string().regex(/^\d{2}:\d{2}$/),
    note: z.string().max(120).optional(),
  }),
]);

export async function POST(request: Request) {
  const auth = await requireAdmin();
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const parsed = AdminActionSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Neispravni admin parametri." }, { status: 400 });
  }

  const { zagrebDate } = getZagrebParts(new Date());
  const data = parsed.data;

  if (data.action === "add_daily_dish") {
    const slug = slugifyDishName(data.name);
    const { data: cat } = await auth.admin
      .from("dish_catalog")
      .upsert(
        {
          slug,
          name: data.name,
          category: data.category,
          is_order_item: false,
          is_curated: true,
        },
        { onConflict: "slug" }
      )
      .select("id")
      .single();

    if (!cat) {
      return NextResponse.json({ error: "Greška kod kataloga." }, { status: 500 });
    }

    await auth.admin.from("daily_menu_entries").upsert(
      {
        menu_date: zagrebDate,
        meal_period: data.meal_period,
        dish_id: cat.id,
        menu_group: data.menu_group || "Službeni meni",
        source: "official",
        availability_status: "available",
        confidence_score: 85,
      },
      { onConflict: "menu_date,meal_period,dish_id" }
    );

    return NextResponse.json({ ok: true });
  }

  if (data.action === "delete_daily_entry") {
    await auth.admin.from("daily_menu_entries").delete().eq("id", data.entry_id);
    return NextResponse.json({ ok: true });
  }

  if (data.action === "promote_dish") {
    await auth.admin
      .from("dish_catalog")
      .update({ is_curated: true })
      .eq("id", data.dish_id);
    return NextResponse.json({ ok: true });
  }

  if (data.action === "update_schedule_override") {
    await auth.admin.from("schedule_rules").upsert(
      {
        day_type: "holiday_override",
        override_date: data.override_date,
        is_closed: data.is_closed,
        open_time: data.open_time,
        close_time: data.close_time,
        note: data.note ?? "Prilagođeno radno vrijeme",
        windows: data.is_closed ? [] : undefined,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "override_date" }
    );
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ ok: true });
}
