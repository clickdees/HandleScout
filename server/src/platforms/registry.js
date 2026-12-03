const safeSegment = (value) => encodeURIComponent(value.trim().replace(/^@/, ''));

export const platforms = [
  {
    id: 'instagram', name: 'Instagram', short: 'IG', group: 'Social', mode: 'automatic',
    profileUrl: (u) => `https://www.instagram.com/${safeSegment(u)}/`,
    note: 'Open the profile and, if needed, verify registration in Instagram. A missing profile is not proof of availability.'
  },
  {
    id: 'tiktok', name: 'TikTok', short: 'TT', group: 'Video', mode: 'automatic',
    profileUrl: (u) => `https://www.tiktok.com/@${safeSegment(u)}`,
    note: 'A public profile marker is checked automatically. Unclear results require browser review.'
  },
  {
    id: 'youtube', name: 'YouTube', short: 'YT', group: 'Video', mode: 'automatic',
    profileUrl: (u) => `https://www.youtube.com/@${safeSegment(u)}`,
    note: 'Open the handle page for manual review. A missing channel does not confirm that the handle can be claimed.'
  },
  {
    id: 'reddit', name: 'Reddit', short: 'r/', group: 'Community', mode: 'automatic',
    profileUrl: (u) => `https://www.reddit.com/user/${safeSegment(u)}/`,
    note: 'A public profile marker is checked automatically. Unclear results require browser review.'
  },
  {
    id: 'github', name: 'GitHub', short: 'GH', group: 'Developer', mode: 'automatic',
    profileUrl: (u) => `https://github.com/${safeSegment(u)}`,
    note: 'Public profile lookup through GitHub REST API. A 404 means not found, not confirmed available.'
  },
  {
    id: 'discord', name: 'Discord', short: 'DS', group: 'Community', mode: 'automatic',
    profileUrl: () => 'https://discord.com/app',
    note: 'Discord profile checks require browser review.'
  },
  {
    id: 'facebook', name: 'Facebook', short: 'FB', group: 'Social', mode: 'automatic',
    profileUrl: (u) => `https://www.facebook.com/${safeSegment(u)}/`,
    note: 'Public profile URLs vary; use Facebook itself to verify.'
  },
  {
    id: 'twitch', name: 'Twitch', short: 'TW', group: 'Streaming', mode: 'automatic',
    profileUrl: (u) => `https://www.twitch.tv/${safeSegment(u)}`,
    note: 'A public profile marker is checked automatically. Unclear results require browser review.'
  },
  {
    id: 'x', name: 'X', short: 'X', group: 'Social', mode: 'automatic',
    profileUrl: (u) => `https://x.com/${safeSegment(u)}`,
    note: 'A public profile marker is checked automatically. Unclear results require browser review.'
  },
  {
    id: 'threads', name: 'Threads', short: 'TH', group: 'Social', mode: 'automatic',
    profileUrl: (u) => `https://www.threads.com/@${safeSegment(u)}`,
    note: 'A public profile marker is checked automatically. Unclear results require browser review.'
  },
  {
    id: 'bluesky', name: 'Bluesky', short: 'BS', group: 'Social', mode: 'automatic',
    profileUrl: (u) => `https://bsky.app/profile/${safeSegment(u)}`,
    note: 'Manual browser review only.'
  },
  {
    id: 'pinterest', name: 'Pinterest', short: 'PI', group: 'Social', mode: 'automatic',
    profileUrl: (u) => `https://www.pinterest.com/${safeSegment(u)}/`,
    note: 'Manual browser review only.'
  },
  {
    id: 'linkedin', name: 'LinkedIn', short: 'IN', group: 'Professional', mode: 'automatic',
    profileUrl: (u) => `https://www.linkedin.com/in/${safeSegment(u)}/`,
    note: 'Profile slugs are not always identical to registration usernames. Verify on LinkedIn.'
  },
  {
    id: 'snapchat', name: 'Snapchat', short: 'SC', group: 'Social', mode: 'automatic',
    profileUrl: (u) => `https://www.snapchat.com/add/${safeSegment(u)}`,
    note: 'Manual browser review only.'
  }
];

const byId = new Map(platforms.map((p) => [p.id, p]));

export function getPlatform(id) {
  return byId.get(id);
}

export function publicPlatformList() {
  return platforms.map(({ id, name, short, group, mode, note }) => ({
    id, name, short, group, mode, note
  }));
}

export function buildProfileUrl(platformId, username) {
  const platform = getPlatform(platformId);
  if (!platform) throw new Error('Unknown platform');
  return platform.profileUrl(username);
}

export function validateUsername(username) {
  if (typeof username !== 'string') return 'Username must be text.';
  const trimmed = username.trim().replace(/^@/, '');
  if (!trimmed) return 'Username is empty.';
  if (trimmed.length > 64) return 'Username is longer than 64 characters.';
  if (/\s|[/?#\\]/.test(trimmed)) return 'Enter a username, not a URL or a value containing spaces or path characters.';
  return null;
}
