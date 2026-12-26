import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// Checks an unlock code typed into the web game against the unlock_codes
// table, so no code has to be written in the page. Gift or master codes are
// rows with `code` set and tier 'master' (or 'lifetime'); revoke one by
// setting revoked_at.
//
// POST { code: string } -> 200 { ok: true, tier } | 404 { ok: false } | 429

const CORS: HeadersInit = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const supabase = createClient(
  Deno.env.get("SUPABASE_URL") ?? "",
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
);

// Best effort limit per visitor, kept in this function instance's memory, so
// codes can't be guessed quickly. Not a hard global limit.
const WINDOW_MS = 60_000;
const MAX_TRIES = 10;
const tries = new Map<string, { count: number; resetAt: number }>();

function limited(ip: string): boolean {
  const now = Date.now();
  const entry = tries.get(ip);
  if (!entry || entry.resetAt <= now) {
    if (tries.size > 5000) tries.clear();
    tries.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > MAX_TRIES;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return reply({ ok: false, error: "method not allowed" }, 405);

  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  if (limited(ip)) return reply({ ok: false, error: "too many tries" }, 429);

  try {
    const { code } = await req.json().catch(() => ({}));
    if (!code || typeof code !== "string" || code.length > 100) {
      return reply({ ok: false, error: "missing code" }, 400);
    }

    const { data: row, error } = await supabase
      .from("unlock_codes")
      .select("tier, revoked_at")
      .eq("code", code.trim())
      .maybeSingle();

    if (error) {
      console.error("[redeem-code] lookup failed", error.message);
      return reply({ ok: false, error: "lookup failed" }, 500);
    }
    if (!row || row.revoked_at) return reply({ ok: false }, 404);

    return reply({ ok: true, tier: row.tier });
  } catch (err) {
    console.error("[redeem-code]", err);
    return reply({ ok: false, error: "server error" }, 500);
  }
});

function reply(body: unknown, status = 200) {
  const headers = new Headers(CORS);
  headers.set("content-type", "application/json");
  return new Response(JSON.stringify(body), { status, headers });
}
