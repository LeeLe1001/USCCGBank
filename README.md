# USCCG Bank

**Play live:** [https://usccgbank.skytrace.uk](https://usccgbank.skytrace.uk)

A bilingual (中文 / English) US credit card gacha & credit-building simulator inspired by USCreditCardGuide / 美卡论坛, featuring **357 real US credit cards**, authentic issuer rules, 3D tearable pre-approval envelopes, Recon negotiations, 72 collectible trophies, and an arcade Bank Lounge.

## Highlights

- **357 Real US Credit Cards**: Tiered `N / R / SR / SSR / UR` pool with real annual fees, current & all-time-high offers, card art, and issuer pools (Chase, AmEx, Citi, BoA, Capital One, Wells Fargo, US Bank, Barclays, Cardless, Discover, etc.).
- **Authentic US Credit Rules**: Chase 5/24 & 2/30, AmEx 2/90 & 5-card slot limit + Pop-Up Jail + NLL bypass, Citi 8/65 & 1/48, BoA 2/3/4, Capital One 1/6m, Wells Fargo 1/6m, Barclays 6/24, non-Capital One business card utilization exclusion, FICO-style credit scoring, and an interactive **Issuer Cooldown Calendar**.
- **Interactive Gameplay**:
  - Real-time 3D envelope tearing, floating bonus tiers, Recon Script roll modal, Retention offers & Gank events, AmEx Financial Review (4506-C), Chase Shutdown risk, Sock-Drawer keep-alive alerts, and USCCG Credit Builder Card recovery.
  - **Arcade Bank Lounge** (`5/24 Dino Runner` & `Credit Snake`) on HTML5 Canvas while resting between credit cycles.
- **Anti-Clone Save Security & Online Referrals (Cloudflare Pages + D1)**:
  - Progress stays fast in each player's browser (`localStorage`), preserved seamlessly across every future deployment.
  - Device binding + rotating session tokens prevent raw save cloning.
  - Single-use burn-after-import **Transfer Codes (`USCCG-XFER-...`)** let you move your save cleanly between devices while preventing code sharing.
  - Shareable single-use **Referral Links (`REF-...`)** block self-referrals and automatically credit bonus points when your friend gets approved.

## Architecture

- **Frontend**: Zero-build static HTML/CSS/Vanilla JS (`index.html`, `styles.css`, `js/`, `data/`, `assets/`).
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
3. Connect this repository to **Cloudflare Pages** (Framework preset: `None`, Build output directory: `.`) and bind the D1 database as `DB`.

## License

[MIT](LICENSE)
