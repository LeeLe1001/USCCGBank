# USCCG Bank

**Play live:** [https://usccgbank.skytrace.uk](https://usccgbank.skytrace.uk)

A bilingual (中文 / English) US credit card gacha & credit-building simulator inspired by USCreditCardGuide / 美卡论坛, featuring **357 real US credit cards**, authentic issuer rules, 3D tearable pre-approval envelopes, Recon negotiations, 73 collectible trophies, and a USCCG Lounge with four mini-games.

## Highlights

- **357 Real US Credit Cards**: Tiered `N / R / SR / SSR / UR` pool with real annual fees, current & all-time-high offers, card art, and issuer pools (Chase, AmEx, Citi, BoA, Capital One, Wells Fargo, US Bank, Barclays, Cardless, Discover, etc.).
- **Authentic US Credit Rules**: Chase 5/24 & 2/30, AmEx 2/90 & 5-card slot limit + Pop-Up Jail + NLL bypass, Citi 8/65 & 1/48, BoA 2/3/4, Capital One 1/6m, Wells Fargo 1/6m, Barclays 6/24, non-Capital One business card utilization exclusion, FICO-style credit scoring, an interactive **Issuer Cooldown Calendar**, and hard-rule warnings (withdraw at 0 HP, or gamble on a 0.5% "broken bank IT" approval).
- **Interactive Gameplay**:
  - Real-time 3D envelope tearing, floating bonus tiers, Recon Script roll modal, Retention offers & Gank events, AmEx Financial Review (4506-C), Chase Shutdown risk, Sock-Drawer keep-alive alerts, and USCCG Credit Builder Card recovery.
  - **USCCG Lounge** with a live waiting board and four quick mini-games: `Statement Rush` & `Swipe Timing` (earn points), `Card Match` & `Forum Exam` (repair FICO), all under monthly caps.
- **Anti-Clone Save Security & Online Referrals (Cloudflare Pages + D1)**:
  - Progress stays fast in each player's browser (`localStorage`), preserved seamlessly across every future deployment.
  - Device binding + rotating session tokens prevent raw save cloning.
  - Single-use burn-after-import **Transfer Codes (`USCCG-XFER-...`)** let you move your save cleanly between devices while preventing code sharing.
  - Shareable single-use **Referral Links (`REF-...`)** block self-referrals and automatically credit bonus points when your friend gets approved.

## Architecture

- **Frontend**: Zero-build static HTML/CSS/Vanilla JS (`index.html`, `css/`, `js/`, `data/`, `assets/`).
  - Stylesheets are split into 17 domain modules under `css/` using native CSS Cascade Layers (`@layer reset, tokens, base, layout, components, views, dialogs, effects, utilities`) and loaded in parallel via `<link>` tags — zero bundler required. Validate architecture hygiene anytime with `python3 scripts/check_css.py`.
- **Backend**: [Cloudflare Pages Functions](functions/api/) + [Cloudflare D1 SQLite](schema.sql).
- **Auto-Deploy**: Connected directly to Cloudflare Pages — every `git push` to `main` deploys automatically without deleting players' local browser saves.

## Local Development

```bash
# Static preview (runs cleanly in offline fallback mode)
python3 -m http.server 8765
# Open http://localhost:8765/
```

To test Cloudflare Pages Functions + D1 locally:

```bash
npx wrangler d1 execute usccgbank-db --local --file=./schema.sql
npx wrangler pages dev .
```

## Deploying Your Own Instance on Cloudflare Pages

1. Create a D1 database (`usccgbank-db`) and run `schema.sql`:
   ```bash
   npx wrangler d1 create usccgbank-db
   npx wrangler d1 execute usccgbank-db --remote --file=./schema.sql
   ```
2. Update `database_id` in `wrangler.toml` with your new D1 database ID.
3. Configure a strong random production secret for IP hashing (used for rate limiting and self-referral protection):
   ```bash
   npx wrangler pages secret put IP_HASH_SALT --project-name=usccgbank
   ```
4. Connect this repository to **Cloudflare Pages** (Framework preset: `None`, Build output directory: `.`) and bind the D1 database as `DB`.

## Automated Verification

```bash
python3 scripts/check_css.py
node --test tests/smoke.test.mjs
```

## License

[MIT](LICENSE)
