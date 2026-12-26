import Stripe from "https://esm.sh/stripe@14?target=deno";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const CORS: HeadersInit = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "*",
  "Access-Control-Allow-Methods": "*",
};

const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") ?? "", {
  apiVersion: "2024-06-20",
  httpClient: Stripe.createFetchHttpClient(),
});

// Only checkouts from Peelr's own payment links unlock Peelr. The same Stripe
// account also sells other things (exhibit prints), and before this check any
// paid checkout on the account unlocked lifetime access. Set
// PEELR_PAYMENT_LINK_IDS (comma separated) to change the list.
const PEELR_PAYMENT_LINKS = new Set(
  (Deno.env.get("PEELR_PAYMENT_LINK_IDS") ??
    "plink_1UAv4f4B3xICkowsa4CMgTzK,plink_1UAv4T4B3xICkowszmgJmZvT,plink_1TcDwl4B3xICkowsAVJO0uzG,plink_1TcDw64B3xICkowsMt6LNamp")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
);

const supabase = createClient(
  Deno.env.get("SUPABASE_URL") ?? "",
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS });
  }

  try {
    const { session_id } = await req.json();
    if (!session_id || typeof session_id !== "string") {
      return reply({ error: "missing session_id" }, 400);
    }

    const { data: existing } = await supabase
      .from("unlock_codes")
      .select("tier, email")
      .eq("stripe_session_id", session_id)
      .is("revoked_at", null)
      .maybeSingle();

    if (existing) {
      return reply({ ok: true, tier: existing.tier, email: existing.email, cached: true });
    }

    const session = await stripe.checkout.sessions.retrieve(session_id, {
      expand: ["customer", "subscription"],
    });

    // Both must hold: the checkout finished AND the money arrived. (The old
    // check let a finished but unpaid checkout through.)
    const paid = session.payment_status === "paid" || session.payment_status === "no_payment_required";
    if (session.status !== "complete" || !paid) {
      return reply({ error: "session not paid" }, 402);
    }

    const link = typeof session.payment_link === "string" ? session.payment_link : session.payment_link?.id;
    if (!link || !PEELR_PAYMENT_LINKS.has(link)) {
      return reply({ error: "not a Peelr purchase" }, 403);
    }

    const tier = session.mode === "subscription" ? "monthly" : "lifetime";

    const email = session.customer_details?.email ?? null;

    let customerId: string | null = null;
    if (typeof session.customer === "string") {
      customerId = session.customer;
    } else if (session.customer && "id" in session.customer) {
      customerId = session.customer.id;
    }

    let subscriptionId: string | null = null;
    if (typeof session.subscription === "string") {
      subscriptionId = session.subscription;
    } else if (session.subscription && "id" in session.subscription) {
      subscriptionId = session.subscription.id;
    }

    const { error: insertErr } = await supabase.from("unlock_codes").insert({
      stripe_session_id: session_id,
      stripe_customer_id: customerId,
      stripe_subscription_id: subscriptionId,
      tier,
      email,
    });

    if (insertErr && !insertErr.message.includes("duplicate")) {
      console.error("insert failed", insertErr);
      return reply({ error: "db insert failed" }, 500);
    }

    return reply({ ok: true, tier, email });
  } catch (err) {
    console.error(err);
    const msg = err instanceof Error ? err.message : String(err);
    return reply({ error: msg }, 500);
  }
});

function reply(body: unknown, status = 200) {
  const headers = new Headers(CORS);
  headers.set("content-type", "application/json");
  return new Response(JSON.stringify(body), { status, headers });
}
