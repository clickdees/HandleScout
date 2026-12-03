# HandleScout implementation plan

## Product decision

HandleScout is a local personal research tool, not a general-purpose scraper. It separates **profile existence** from **registration availability**. A missing profile is never automatically labeled available.

The selected operating model is:

- React frontend.
- Node.js local API.
- Headless Playwright checks for public profile evidence.
- Manual review opens in a new tab in the user's regular browser.
- Sequential headless profile checks for selected platforms.
- Browser-assisted manual review when a profile check is missing or ambiguous.
- No API signup requirement in this release, no stealth plugins, no proxy rotation, no CAPTCHA bypass, and no hidden collection of page content.

## Milestone 1 — Local foundation (implemented)

- [x] React + Vite interface based on the supplied HandleScout visual direction.
- [x] Node.js + Fastify API bound to `127.0.0.1`.
- [x] Manual review opens the profile URL in a regular browser tab.
- [x] Browser executable path and browser-binary cache can be configured in `.env`.
- [x] Local `.env` and cache directories excluded from Git.

## Milestone 2 — Bulk handle workflow (implemented)

- [x] One username per line.
- [x] Keyword-based prefix/suffix name ideas and a copyable ChatGPT prompt.
- [x] Case-insensitive duplicate removal while preserving first-seen input spelling and order.
- [x] Fourteen platform selections with Select All, Clear, and search.
- [x] Per-username/per-platform result records.
- [x] Live updates through Server-Sent Events.
- [x] Stop/cancel current batch.
- [x] Manual result confirmation: Taken, Available (user-confirmed), or Unclear.
- [x] CSV export.
- [x] Persist automatic and user-confirmed results locally; reuse saved checks in later batches with a fresh-check option.
- [x] Status badges distinguish taken, user-confirmed available, not found/unconfirmed, manual review, rate limited, access denied, error, and invalid input.

## Milestone 3 — First automatic integration (implemented)

- [x] GitHub public user lookup through `GET https://api.github.com/users/{username}`.
- [x] No GitHub developer registration or token required for this public lookup.
- [x] A `200` response becomes `TAKEN` (profile exists).
- [x] A `404` response becomes `NOT_FOUND_UNCONFIRMED`, not available.
- [x] `403`/`429` rate-limit responses stop further requests and respect provider reset headers when present.
- [x] A non-rate-limit `403` stops GitHub requests for the current server run.
- [x] No automatic retries.
- [x] A global shared queue prevents concurrent GitHub lookups across multiple batches.
- [x] Default request spacing is 2 seconds and default cache TTL is 15 minutes.
- [x] GitHub format validation prevents clearly invalid names from being sent to the endpoint.

## Milestone 4 — Additional platform automation (implemented)

For each platform, the headless browser checks for a platform-specific visible profile marker and skims visible text in memory for profile details. A marker or clear account detail can confirm that a profile exists; missing or ambiguous evidence requires browser review and never confirms registration availability. Do not bypass challenges, sign-in, or anti-bot controls.

The checker runs once per selected username and platform in sequence. Platforms without a stable public marker remain browser-assisted. No platform should be marked `AVAILABLE_CONFIRMED` based solely on a missing profile page.

## Milestone 5 — Domain finder (backlog)

Add domain availability as a separate capability. Use an authoritative registrar or registry/RDAP source suitable for registration status. DNS resolution alone does not establish whether a domain can be registered. The registrar integration should be chosen only if its access terms and any account requirements fit the no-signup personal-tool goal.

## Acceptance criteria

- Starting a batch with repeated names reuses one saved check or performs one fresh check per unique username and selected platform.
- Results retain original first-seen username order.
- Uncertain checks open a platform-specific URL in the user's regular browser; the headless checker does not save page text or profile content.
- A user must explicitly record a manual result.
- GitHub `404` never becomes available without a separate user confirmation.
- GitHub rate-limit responses stop additional API traffic from all active batches.
- Cancelling a batch aborts an in-flight GitHub request and marks unprocessed items cancelled.
- The app binds to loopback and does not provide a remote-access mode by default.

## Current scope boundary

This project is a working local starter for the **Names & Socials** stage. The supplied three-stage visual stepper is retained, but channel-pitch generation and the domain finder are not implemented in this release.
