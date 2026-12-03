# HandleScout Local

A personal, local-first username research tool built with React, Node.js, and Playwright.

It keeps the supplied HandleScout cobalt-and-paper design direction and focuses this first working release on **Names & Socials**. The channel-pitch generator and domain-registration finder are not implemented in this starter build.

## What this version does

- Accepts a list of usernames, one per line.
- Generates prefix/suffix name ideas from comma-separated keywords, with selectable styles and a rough zxcvbn-based taken estimate on each idea; also builds a copyable ChatGPT prompt from your inputs.
- Offers 14 platform checkboxes, with none selected by default.
- Removes duplicate names while preserving the first entered spelling and order.
- Checks selected platforms sequentially and opens uncertain results in a new tab in your regular browser for review.
- Lets you record `Taken`, `Available (confirmed by you)`, or `Unclear` after manual review.
- Keeps `Not found` distinct from `Available`.
- Saves automatic and manually confirmed checks locally and reuses prior results by default; turn off reuse to check again.
- Shows batch progress, filterable results, per-platform statuses, cancellation, and a local cache of confirmed profile matches.
- Binds the local API to `127.0.0.1`; it is not designed as a public service.

## Important limitations

This is not a universal automated availability checker. A public profile lookup can establish that a profile exists, but it generally cannot establish that a username is claimable. The idea-chip percentage is a rough guessability model with a one-billion-user assumption, not measured availability data. A missing profile can mean reserved, suspended, deleted, restricted, hidden, or simply not discoverable.

The headless check looks for a platform-specific profile marker and skims visible page text in memory for account details such as follower or friend counts. It does not save page text or profile content. It does not inject scripts, use stealth or fingerprint-spoofing plugins, rotate proxies, bypass CAPTCHAs, or defeat anti-bot controls. Missing or ambiguous evidence can be reviewed in a new tab in your regular browser, using your existing sign-ins.

GitHub checks use its public user lookup with a two-second pause between requests. Other selected platforms are checked one at a time in headless Playwright; a profile marker or clear account details in the page text can confirm that the profile exists. If the page is missing, blocked, or ambiguous, it becomes **Needs browser review**. These checks do not establish handle registration availability. No retries are attempted automatically; GitHub rate-limit responses pause further GitHub checks.

Official references:

- GitHub REST API rate limits: <https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api>
- GitHub user endpoint: <https://docs.github.com/en/rest/users/users#get-a-user>

## Requirements

- Node.js 20 or newer (Node.js 22 LTS is a good choice).
- npm.
- Windows, macOS, or Linux.
- Either Playwright's bundled Chromium, or an installed Chrome/Edge/Chromium executable you can point to in `.env`.

## Install

1. Extract the project folder.
2. Open a terminal in the extracted `handlescout-local` folder.
3. Install dependencies:

   ```bash
   npm install
   ```

4. Create your local environment file:

   **Windows PowerShell:**

   ```powershell
   Copy-Item .env.example .env
   ```

   **macOS / Linux:**

   ```bash
   cp .env.example .env
   ```

5. Choose your browser configuration in `.env`.

   - Leave `BROWSER_EXECUTABLE_PATH` empty to use Playwright's bundled Chromium.
   - Or point it to the Chrome, Edge, or Chromium executable on your computer. Using Playwright's bundled Chromium is the most predictable option; a different installed browser version is not guaranteed to match the Playwright release.

6. If you are using the bundled browser and it has not been downloaded, install Chromium:

   ```bash
   npx playwright install chromium
   ```

7. Start HandleScout:

   ```bash
   npm run dev
   ```

8. Open **http://127.0.0.1:5173** in your regular browser. The API runs locally at **http://127.0.0.1:3030**.

Stop the app with `Ctrl+C` in the terminal.

Convenience launchers are included: double-click `start-windows.bat` on Windows, or run `./start-macos-linux.sh` on macOS/Linux. They create `.env` from the example and install dependencies if `node_modules` is missing.

## Browser configuration

Example `.env` values:

```env
HOST=127.0.0.1
PORT=3030

# Leave blank for Playwright's bundled Chromium.
BROWSER_EXECUTABLE_PATH=
PLAYWRIGHT_BROWSERS_PATH=

GITHUB_MIN_INTERVAL_MS=2000
GITHUB_CACHE_TTL_MS=900000
CHECK_TIMEOUT_MS=15000
MAX_USERNAMES_PER_BATCH=20
```

### Executable path examples

**Windows:**

```env
BROWSER_EXECUTABLE_PATH="C:\Program Files\Google\Chrome\Application\chrome.exe"
```

**macOS:**

```env
BROWSER_EXECUTABLE_PATH=/Applications/Google Chrome.app/Contents/MacOS/Google Chrome
```

**Linux:**

```env
BROWSER_EXECUTABLE_PATH=/usr/bin/google-chrome
```

`BROWSER_EXECUTABLE_PATH` points to a browser executable, not the Playwright npm package. `PLAYWRIGHT_BROWSERS_PATH` is a separate Playwright environment variable that can point to a shared Playwright browser-binary cache if you already maintain one. The project still needs the `playwright` npm package in its Node dependency tree.

## Browser review

Click **Open in browser** to open the profile in a new tab in the same browser where HandleScout is running. If your browser blocks the tab, allow popups for the local HandleScout page and click again.

## How to use it

1. Enter one username per line, or generate ideas from comma-separated keywords. Choose prefix-only, suffix-only, or combined styles, then add the ideas you like.
2. Open the ChatGPT prompt if you want more suggestions; it includes your current names, keyword, and selected platforms.
3. Leave **Reuse saved checks** on to skip checks already in local history, or turn it off to run fresh checks.
4. Choose the platforms you want and click **Check selected platforms**.
5. Review the results. Open uncertain profiles from their result rows; when relevant, verify claimability using the platform's registration flow.
6. Record **Taken**, **Available**, or **Unclear** after review.

Only choose **Available** when you have verified the platform's registration flow itself. A missing profile page alone is not sufficient.

## Local data and privacy

- The app does not upload usernames to a HandleScout server or third-party analytics service.
- GitHub API lookups and headless profile-page checks go directly from your computer to the selected platforms.
- Results are held in server memory while the local process runs.
- The latest check for each username/platform is saved in `.handlescout-data/check-history.json` and can be reused in future batches.
- Confirmed public-profile matches are cached in `.handlescout-data/public-profile-cache.json`.
- Profile checks open in your regular browser, so the platform sign-ins already in that browser are available for manual review.
- `.env`, `.handlescout-data`, and `node_modules` are excluded by `.gitignore`.

## Project structure

```text
handlescout-local/
├── client/
│   ├── index.html
│   ├── vite.config.js
│   └── src/
│       ├── App.jsx
│       ├── main.jsx
│       └── styles.css
├── server/
│   └── src/
│       ├── platforms/registry.js
│       ├── services/batch-manager.js
│       ├── services/github-checker.js
│       ├── services/profile-checker.js
│       └── server.js
├── .env.example
├── .gitignore
└── package.json
```

## Troubleshooting

- **`Could not connect to the local HandleScout server`:** Confirm both the API and Vite server started in the terminal. Restart with `npm run dev`.
- **Port 3030 or 5173 is in use:** Stop the other local process using that port, or change the matching configuration in `server/src/server.js` / `client/vite.config.js`.
- **Playwright cannot launch the browser:** Check `BROWSER_EXECUTABLE_PATH`, or run `npx playwright install chromium` and leave the path blank.
- **GitHub returns rate limited:** HandleScout stops sending GitHub requests and shows the provider reset information when available. Wait for the indicated reset; do not keep restarting batches to test the limit.
- **A platform says page unavailable:** This is a manual review result, not an availability verdict. Check it in your regular browser, where you may already be signed in, or mark the result unclear.

## Tests

Run the dependency-free unit tests with:

```bash
npm test
```

The tests cover platform URL construction, input validation, and GitHub response classification.

## Development notes

- The platform registry is in `server/src/platforms/registry.js`.
- Add a platform there with a human-readable label and a trusted profile URL builder. Do not accept arbitrary URLs from the browser UI.
- Keep profile lookup and registration availability as separate capabilities when adding a future adapter.
- Any new automatic integration should have a documented, permitted method, explicit rate-limit handling, no blind retries, and a test that distinguishes `NOT_FOUND_UNCONFIRMED` from `AVAILABLE_CONFIRMED`.
