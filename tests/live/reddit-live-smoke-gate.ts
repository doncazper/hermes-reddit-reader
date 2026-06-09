export interface RedditLiveSmokeGate {
  shouldRun: boolean;
  reason: string;
  subreddit: string;
}

type SmokeEnv = Record<string, string | undefined>;

const commonRequiredKeys = [
  "REDDIT_CLIENT_ID",
  "REDDIT_USER_AGENT",
  "REDDIT_ALLOWED_SUBREDDITS"
] as const;

const placeholderPattern =
  /^(example|fake|test|placeholder|changeme|client-id|client-secret)$/i;

function looksPlaceholder(value: string): boolean {
  const normalized = value.trim();
  return (
    placeholderPattern.test(normalized) ||
    normalized.startsWith("example-") ||
    normalized.startsWith("example_") ||
    normalized.startsWith("fake-") ||
    normalized.startsWith("fake_")
  );
}

function parseAllowedSubreddits(value: string | undefined): string[] {
  if (value === undefined) {
    return [];
  }

  return value
    .split(",")
    .map((subreddit) => subreddit.trim())
    .filter((subreddit) => subreddit.length > 0);
}

export function getRedditLiveSmokeGate(
  env: SmokeEnv = process.env
): RedditLiveSmokeGate {
  const appType = env.REDDIT_APP_TYPE ?? "script";
  const allowedSubreddits = parseAllowedSubreddits(
    env.REDDIT_ALLOWED_SUBREDDITS
  );
  const requestedSubreddit =
    env.REDDIT_LIVE_SMOKE_SUBREDDIT ?? allowedSubreddits[0] ?? "announcements";

  if (env.RUN_REDDIT_LIVE_SMOKE !== "1") {
    return {
      shouldRun: false,
      reason: "RUN_REDDIT_LIVE_SMOKE is not set to 1",
      subreddit: requestedSubreddit
    };
  }

  if (appType !== "script" && appType !== "installed") {
    return {
      shouldRun: false,
      reason: "REDDIT_APP_TYPE must be script or installed",
      subreddit: requestedSubreddit
    };
  }

  const requiredKeys = [
    ...commonRequiredKeys,
    ...(appType === "script"
      ? (["REDDIT_CLIENT_SECRET"] as const)
      : (["REDDIT_REDIRECT_URI"] as const))
  ];

  const missingKeys = requiredKeys.filter(
    (key) => env[key] === undefined || env[key]?.trim() === ""
  );
  if (missingKeys.length > 0) {
    return {
      shouldRun: false,
      reason: `Missing required Reddit live smoke env vars: ${missingKeys.join(", ")}`,
      subreddit: requestedSubreddit
    };
  }

  const placeholderKeys = requiredKeys.filter((key) =>
    looksPlaceholder(env[key] ?? "")
  );
  if (placeholderKeys.length > 0) {
    return {
      shouldRun: false,
      reason: `Reddit live smoke env vars look like placeholders: ${placeholderKeys.join(", ")}`,
      subreddit: requestedSubreddit
    };
  }

  if (!allowedSubreddits.includes(requestedSubreddit)) {
    return {
      shouldRun: false,
      reason:
        "REDDIT_LIVE_SMOKE_SUBREDDIT must be included in REDDIT_ALLOWED_SUBREDDITS",
      subreddit: requestedSubreddit
    };
  }

  return {
    shouldRun: true,
    reason: "Reddit live smoke opt-in and OAuth env vars are present",
    subreddit: env.REDDIT_LIVE_SMOKE_SUBREDDIT ?? "announcements"
  };
}
