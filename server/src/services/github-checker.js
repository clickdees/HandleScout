const API_BASE = 'https://api.github.com/users/';

export async function checkGitHubProfile(username, options = {}) {
  const timeoutMs = Number(options.timeoutMs ?? 15000);
  const signal = options.signal;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(new Error('Request timed out')), timeoutMs);
  const abortFromBatch = () => controller.abort(signal.reason || new Error('Batch cancelled'));
  signal?.addEventListener('abort', abortFromBatch, { once: true });

  try {
    const response = await fetch(`${API_BASE}${encodeURIComponent(username)}`, {
      method: 'GET',
      headers: {
        'Accept': 'application/vnd.github+json',
        'User-Agent': 'HandleScout-Local/1.0',
        'X-GitHub-Api-Version': '2022-11-28'
      },
      signal: controller.signal
    });

    const resetEpoch = Number(response.headers.get('x-ratelimit-reset'));
    const retryAfterSeconds = Number(response.headers.get('retry-after'));
    const resetAt = Number.isFinite(resetEpoch) && resetEpoch > 0
      ? resetEpoch * 1000
      : (Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0
          ? Date.now() + retryAfterSeconds * 1000
          : null);

    if (response.status === 200) {
      const user = await response.json();
      return {
        status: 'TAKEN',
        message: `Public GitHub profile found${user.login ? `: @${user.login}` : '.'}`,
        profileUrl: user.html_url || `https://github.com/${encodeURIComponent(username)}`,
        checkedAt: new Date().toISOString(),
        rateLimit: readRateHeaders(response.headers)
      };
    }

    if (response.status === 404) {
      return {
        status: 'NOT_FOUND_UNCONFIRMED',
        message: 'GitHub returned 404. This does not confirm that the username is available for registration.',
        profileUrl: `https://github.com/${encodeURIComponent(username)}`,
        checkedAt: new Date().toISOString(),
        rateLimit: readRateHeaders(response.headers)
      };
    }

    if (response.status === 429 || response.status === 403) {
      const body = await response.text().catch(() => '');
      const remaining = response.headers.get('x-ratelimit-remaining');
      const isRateLimit = response.status === 429 || remaining === '0' || /rate limit|secondary rate/i.test(body);
      if (isRateLimit) {
        return {
          status: 'RATE_LIMITED',
          message: 'GitHub rate limit reached. HandleScout has stopped GitHub checks.',
          retryAt: resetAt ? new Date(resetAt).toISOString() : null,
          checkedAt: new Date().toISOString(),
          rateLimit: readRateHeaders(response.headers)
        };
      }
      return {
        status: 'ACCESS_DENIED',
        message: 'GitHub returned 403 Forbidden. HandleScout stopped further GitHub requests for this batch; no retry was attempted.',
        checkedAt: new Date().toISOString(),
        rateLimit: readRateHeaders(response.headers)
      };
    }

    if (response.status >= 500) {
      return {
        status: 'ERROR',
        message: `GitHub is temporarily unavailable (HTTP ${response.status}). No automatic retry was attempted.`,
        checkedAt: new Date().toISOString(),
        rateLimit: readRateHeaders(response.headers)
      };
    }

    return {
      status: 'ERROR',
      message: `GitHub returned HTTP ${response.status}. Check the provider response before trying again.`,
      checkedAt: new Date().toISOString(),
      rateLimit: readRateHeaders(response.headers)
    };
  } catch (error) {
    if (signal?.aborted) throw signal.reason || error;
    if (controller.signal.aborted) {
      return {
        status: 'ERROR',
        message: 'GitHub request timed out. No automatic retry was attempted.',
        checkedAt: new Date().toISOString()
      };
    }
    return {
      status: 'ERROR',
      message: error?.message || 'Network request failed.',
      checkedAt: new Date().toISOString()
    };
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', abortFromBatch);
  }
}

function readRateHeaders(headers) {
  return {
    limit: headers.get('x-ratelimit-limit'),
    remaining: headers.get('x-ratelimit-remaining'),
    reset: headers.get('x-ratelimit-reset')
  };
}
