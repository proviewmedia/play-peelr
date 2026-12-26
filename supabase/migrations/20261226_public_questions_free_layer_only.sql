-- NOT APPLIED. Run only after:
--   1. the premium-questions and redeem-code Edge Functions are deployed,
--   2. the web game change that uses them is live, and
--   3. the iOS app no longer reads paid layers with the public key
--      (otherwise App Store subscribers lose layers 2 to 5).
--
-- Limits what the public (anon) key can read to the free layer. Paid layers
-- are then served only by the premium-questions function.

drop policy if exists "Allow public read" on public.questions;

create policy "Public can read the free layer"
  on public.questions for select
  to anon, authenticated
  using (active = true and layer = 1);

-- To undo:
--   drop policy if exists "Public can read the free layer" on public.questions;
--   create policy "Allow public read" on public.questions for select using (active = true);
