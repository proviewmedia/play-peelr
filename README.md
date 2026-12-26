# Peelr website

**Peel back the person in front of you.**

The website and web version of Peelr, the conversation card game, live at
[www.playpeelr.com](https://www.playpeelr.com). There is also an iOS app
([App Store](https://apps.apple.com/app/peelr/id6759850540)), built from a separate codebase.

## What's here

| Path | What it is |
| --- | --- |
| `index.html` | Home page (marketing, FAQ, pricing) with `site.css`, `assets/nav.js`, `assets/home.js` |
| `play.html` | The web game (served at `/play`): decks, layers, unlock modal, sharing, Spanish |
| `support.html`, `privacy.html` | Support and privacy pages |
| `404.html` | Shown by GitHub Pages for any address that doesn't exist |
| `carousel-*.html` | Social media carousel layouts (noindex, not linked from the site) |
| `manifest.json`, `sw.js`, `icons/` | Installable web app settings and the offline cache |
| `robots.txt`, `sitemap.xml`, `og-image.*` | Search and link preview files |
| `<month>-2026/`, `*.sql` | Monthly question sets as SQL, kept for reference |
| `supabase/` | Edge Functions (`verify-purchase`, `premium-questions`, `redeem-code`), the `unlock_codes` table SQL, and migrations |
| `scripts/check-site.mjs` | The site check that CI runs |

`css/`, `js/`, `DEPLOYMENT.md`, `FILE_OVERVIEW.md` and `QUICKSTART.md` are from the first
version of the site and are no longer used by any page.

## How it works

- **Questions** come from the `questions` table in the Supabase project
  `ulceqexaniglqqriwdpt`. Pages read rows where `active = true` with the public anon key
  (read only, protected by row level security). A new set of 500 goes live each month.
- **Unlocking** layers 2 to 5 on the web goes through Stripe Payment Links. After payment,
  Stripe sends the player back to `/play?session_id=...`, the `verify-purchase` Edge
  Function confirms it with Stripe and records it in `unlock_codes`, and the browser keeps
  the session id as its proof of purchase. Unlock codes are checked by the `redeem-code`
  function against `unlock_codes` (rows with `code` set), so no code is written in the page.
- **Paid questions** come from the `premium-questions` function, which answers only for a
  proof it finds in `unlock_codes` (and, for monthly, an active Stripe subscription). The
  free layer is read from the table directly.
- **Analytics**: Google Analytics 4 (`G-YTBV7M6D75`) on the home page and the game. The
  privacy page describes what is collected.
- **Language**: English and Spanish, switched in the game's settings and saved on the device.

## Edge Functions

Deployed to the Supabase project `ulceqexaniglqqriwdpt`. `check-status` and
`billing-portal` are deployed there too but their source isn't in this repo yet.

```
supabase functions deploy premium-questions --project-ref ulceqexaniglqqriwdpt
supabase functions deploy redeem-code --project-ref ulceqexaniglqqriwdpt
```

They use the project's existing `STRIPE_SECRET_KEY` secret. Deploy them before merging
any page change that calls them.

## Running it locally

No build step. From this folder:

```
python3 -m http.server 8000
```

Then open http://localhost:8000 (use `/play.html` for the game, since the clean `/play`
address only works on GitHub Pages).

## Checks

`node scripts/check-site.mjs` (Node 18 or newer, no install) checks every page for broken
local links and images, missing titles, descriptions, `lang` and image alt text, invalid
JSON-LD, and files named in `sitemap.xml`, `manifest.json` and `sw.js` that don't exist.
GitHub Actions runs it on every pull request and push to main.

## Deploying

The site is served by GitHub Pages from `main` (custom domain in `CNAME`). Merging to
`main` publishes it within a minute or two. To undo a bad change, revert the commit on
`main` (`git revert <commit>`) and push; Pages republishes the previous version.

When you change a file listed in `sw.js`, bump `CACHE_NAME` there so returning visitors
get the new version.

## Other jobs

- `.github/workflows/keep-supabase-alive.yml` pings Supabase every 3 days so the free
  project doesn't pause. It needs the `SUPABASE_ANON_KEY` repository secret.
- Dependabot keeps the GitHub Actions versions current.

## Contact

[Instagram](https://instagram.com/playpeelr) ·
[TikTok](https://tiktok.com/@playpeelr) ·
[X](https://x.com/playpeelr)
