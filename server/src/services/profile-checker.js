import { chromium } from 'playwright';

let browserPromise;

// These selectors are positive signals that a platform rendered a profile.
// A missing signal is always a manual review, never an availability verdict.
const profileSignals = {
  instagram: 'main article',
  tiktok: '[data-e2e="user-title"], [data-e2e="user-page"]',
  youtube: 'ytd-c4-tabbed-header-renderer, ytd-channel-tagged-page-header-renderer, #channel-header',
  reddit: 'shreddit-profile-page, [data-testid="profile-header"]',
  facebook: 'div[data-pagelet="ProfileTimeline"], div[data-pagelet="ProfileHeaderPagelet"]',
  twitch: 'h1[data-a-target="user-channel-header"], main [data-a-target="channel-info-content"]',
  x: '[data-testid="UserName"]',
  threads: 'main header a[href*="/@"]',
  bluesky: '[data-testid="profileHeader"]',
  pinterest: '[data-test-id="profile-header"], [data-test-id="profile-header-container"]',
  linkedin: 'main section[data-view-name="profile-card"] h1, main .pv-text-details__left-panel h1',
  snapchat: 'main [data-testid="profile-header"], main [data-test="profile-header"]'
};

const ambiguousPageText = /only shared (?:it|this|that)|small group of people|changed who can see|may have been deleted|might have been deleted|could have been deleted|(?:it's|it is|has been|was) deleted|content (?:isn't available|is not available|is available|unavailable)|page (?:isn't available|is not available|is available|unavailable)|we couldn't find|we can't find|doesn't exist|does not exist|no results found/i;
const profileDetailText = /\b(?:\d[\d,.]*\s*(?:[kmb]\s*)?)?(?:followers?|following|friends?|subscribers?|posts?|videos?|connections?|karma|views?|likes?|photos?|members?|reactions?|tweets?|reposts?|pins?|boards?|streams?|uploads?|articles?|fans?|supporters?)\b|\b(?:private account|this account is private|mutual friends)\b/i;
const profileActionText = /\b(?:subscribe|subscribed|follow|followed|message|add friend|connect)\b/i;
const existingEmptyChannelText = /\bthis channel (?:doesn't|does not) have any content\b/i;
const signInPath = /\/(?:login|log-in|signin|sign-in|auth|checkpoint|challenge)(?:\/|$)/i;

function hasProfileTextEvidence(text, title, username, pageUrl) {
  if (!text && !title) return false;
  const normalizedUsername = username.trim().replace(/^@/, '').toLowerCase();
  const normalizedText = `${title}\n${text}`.toLowerCase();
  const currentUrl = new URL(pageUrl);
  if (signInPath.test(currentUrl.pathname)) return false;

  const normalizedPath = decodeURIComponent(currentUrl.pathname).toLowerCase();
  const handleInProfilePath = normalizedPath.includes(normalizedUsername);
  const targetAppearsOnPage = normalizedText.includes(normalizedUsername);
  const targetContext = targetAppearsOnPage || handleInProfilePath;
  return targetContext && (
    profileDetailText.test(normalizedText)
    || profileActionText.test(normalizedText)
    || existingEmptyChannelText.test(normalizedText)
  );
}

async function getBrowser() {
  if (!browserPromise) {
    const executablePath = process.env.BROWSER_EXECUTABLE_PATH?.trim();
    browserPromise = chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) }).catch((error) => {
      browserPromise = undefined;
      throw error;
    });
  }
  const browser = await browserPromise;
  if (!browser.isConnected()) {
    browserPromise = undefined;
    return getBrowser();
  }
  return browser;
}

export async function checkPublicProfile(platform, username, profileUrl, options = {}) {
  const checkedAt = new Date().toISOString();
  const manual = (reason) => ({
    status: 'MANUAL_REQUIRED',
    message: reason,
    profileUrl,
    checkedAt
  });

  const selector = profileSignals[platform];

  let page;
  let closeOnAbort;
  try {
    const browser = await getBrowser();
    page = await browser.newPage();
    closeOnAbort = () => page.close().catch(() => {});
    options.signal?.addEventListener('abort', closeOnAbort, { once: true });
    const response = await page.goto(profileUrl, {
      waitUntil: 'domcontentloaded',
      timeout: Number(options.timeoutMs || 15000)
    });
    if (options.signal?.aborted) throw options.signal.reason || new Error('Check cancelled.');

    // Allow client-rendered profile headers a short opportunity to appear.
    await page.waitForTimeout(1200);
    if (options.signal?.aborted) throw options.signal.reason || new Error('Check cancelled.');

    // Inspect text in memory only. Ambiguous privacy/deletion messages take
    // precedence over other text because they cannot establish whether the
    // account still exists.
    let pageText = await page.locator('main').first().innerText({ timeout: 1500 }).catch(() => '');
    if (!pageText.trim()) pageText = await page.locator('body').innerText({ timeout: 1500 }).catch(() => '');
    const shortText = pageText.slice(0, 12000);
    const title = await page.title().catch(() => '');
    if (ambiguousPageText.test(`${title}\n${shortText}`)) {
      return manual('The page suggests a visibility or deletion issue. Open in browser to review.');
    }
    if (response?.status() === 404) {
      return manual('Profile page returned 404. This does not confirm availability; open in browser to review.');
    }

    const found = selector
      ? await page.locator(selector).first().isVisible().catch(() => false)
      : false;
    const textEvidence = hasProfileTextEvidence(shortText, title, username, page.url());
    if (found || textEvidence) {
      return {
        status: 'TAKEN',
        message: found ? 'A public profile page was detected.' : 'Profile details were detected in the page text.',
        profileUrl: page.url(),
        checkedAt
      };
    }

    if (response?.status() >= 500 || response?.status() === 429 || response?.status() === 403) {
      return manual(`The platform returned HTTP ${response.status()}; open in browser to review.`);
    }

    return manual(`No clear ${platform} profile signal was detected. Open in browser to review.`);
  } catch (error) {
    if (options.signal?.aborted) throw options.signal.reason || error;
    return manual('The automatic check could not confirm this profile. Open in browser to review.');
  } finally {
    if (closeOnAbort) options.signal?.removeEventListener('abort', closeOnAbort);
    await page?.close().catch(() => {});
  }
}

export async function closeProfileChecker() {
  if (!browserPromise) return;
  try {
    const browser = await browserPromise;
    await browser.close();
  } catch {
    // Ignore shutdown errors.
  } finally {
    browserPromise = undefined;
  }
}
