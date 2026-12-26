import Stripe from "https://esm.sh/stripe@14?target=deno";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// Returns this month's paid questions (layers 2 to 5) to a player who can
// prove they paid. The proof is what the web game already keeps in the
// browser as `peelr-code`: the Stripe Checkout session id from the purchase,
// or an unlock code. Both are looked up in unlock_codes with the service role,
// so the questions never have to be readable with the public key.
//
// POST { proof: string } -> 200 { questions: [{ deck, layer, text_en, text_es }] }
//                         -> 403 { error } when the proof doesn't check out

const CORS: HeadersInit = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") ?? "", {
  apiVersion: "2024-06-20",
  httpClient: Stripe.createFetchHttpClient(),
});

const supabase = createClient(
  Deno.env.get("SUPABASE_URL") ?? "",
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
);

// Same grace states as check-status: past_due stays open while Stripe retries.
const ACTIVE_STATES = ["active", "trialing", "past_due"];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return reply({ error: "method not allowed" }, 405);

  try {
    const { proof } = await req.json().catch(() => ({}));
    if (!proof || typeof proof !== "string" || proof.length > 300) {
      return reply({ error: "missing proof" }, 400);
    }

    const column = proof.startsWith("cs_") ? "stripe_session_id" : "code";
    const { data: grant, error: grantErr } = await supabase
      .from("unlock_codes")
      .select("tier, stripe_subscription_id, revoked_at")
      .eq(column, proof)
      .maybeSingle();

    if (grantErr) {
      console.error("[premium-questions] lookup failed", grantErr.message);
      return reply({ error: "lookup failed" }, 500);
    }
    if (!grant || grant.revoked_at) {
      return reply({ error: "not unlocked" }, 403);
    }

    if (grant.tier === "monthly") {
      if (!grant.stripe_subscription_id) return reply({ error: "no subscription" }, 403);
      const sub = await stripe.subscriptions.retrieve(grant.stripe_subscription_id);
      if (!ACTIVE_STATES.includes(sub.status)) {
        return reply({ error: "subscription not active", status: sub.status }, 403);
      }
    }

    const { data: questions, error: qErr } = await supabase
      .from("questions")
      .select("deck, layer, text_en, text_es")
      .eq("active", true)
      .gte("layer", 2)
      .order("deck")
      .order("layer");

    if (qErr) {
      console.error("[premium-questions] questions query failed", qErr.message);
      return reply({ error: "questions unavailable" }, 500);
    }

    return reply({ questions: questions ?? [] }, 200, {
      // Per player answer: never cache it in a shared cache.
      "Cache-Control": "private, no-store",
    });
  } catch (err) {
    console.error("[premium-questions]", err);
    return reply({ error: "server error" }, 500);
  }
});

function reply(body: unknown, status = 200, extra: Record<string, string> = {}) {
  const headers = new Headers(CORS);
  headers.set("content-type", "application/json");
  for (const [k, v] of Object.entries(extra)) headers.set(k, v);
  return new Response(JSON.stringify(body), { status, headers });
}
