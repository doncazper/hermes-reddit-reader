import { z } from "zod";

const numberFromString = z.coerce.number();

const envSchema = z
  .object({
    DATABASE_URL: z.string().min(1),
    CONTENT_CACHE_TTL_HOURS: numberFromString.int().positive(),
    DIGEST_DEFAULT_SIZE: numberFromString.int().min(1).max(100),
    SCAN_INTERVAL_MINUTES: numberFromString.int().positive(),
    MIN_RELEVANCE_SCORE: numberFromString.min(0).max(1),
    MIN_QUALITY_SCORE: numberFromString.min(0).max(1),
    MAX_AD_SPAM_RISK: numberFromString.min(0).max(1),
    REDDIT_ACCESS_MODE: z
      .enum(["oauth", "local_import", "disabled"])
      .default("disabled"),
    REDDIT_APP_TYPE: z.enum(["script", "installed"]).default("script"),
    REDDIT_CLIENT_ID: z.string().min(1).optional(),
    REDDIT_CLIENT_SECRET: z.string().optional(),
    REDDIT_REDIRECT_URI: z.string().url().optional(),
    REDDIT_USER_AGENT: z.string().min(1).optional(),
    REDDIT_ALLOWED_SUBREDDITS: z.string().optional()
  })
  .superRefine((env, ctx) => {
    if (env.REDDIT_ACCESS_MODE !== "oauth") {
      return;
    }

    for (const key of [
      "REDDIT_CLIENT_ID",
      "REDDIT_USER_AGENT",
      "REDDIT_ALLOWED_SUBREDDITS"
    ] as const) {
      if (env[key] === undefined || env[key]?.trim() === "") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [key],
          message: `${key} is required when REDDIT_ACCESS_MODE is oauth`
        });
      }
    }

    if (
      env.REDDIT_APP_TYPE === "script" &&
      (env.REDDIT_CLIENT_SECRET === undefined ||
        env.REDDIT_CLIENT_SECRET.trim() === "")
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["REDDIT_CLIENT_SECRET"],
        message:
          "REDDIT_CLIENT_SECRET is required when REDDIT_ACCESS_MODE is oauth and REDDIT_APP_TYPE is script"
      });
    }

    if (
      env.REDDIT_APP_TYPE === "installed" &&
      (env.REDDIT_REDIRECT_URI === undefined ||
        env.REDDIT_REDIRECT_URI.trim() === "")
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["REDDIT_REDIRECT_URI"],
        message:
          "REDDIT_REDIRECT_URI is required when REDDIT_ACCESS_MODE is oauth and REDDIT_APP_TYPE is installed"
      });
    }

    for (const subreddit of parseAllowedSubreddits(
      env.REDDIT_ALLOWED_SUBREDDITS
    )) {
      if (!SUBREDDIT_NAME_PATTERN.test(subreddit)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["REDDIT_ALLOWED_SUBREDDITS"],
          message: `Invalid subreddit in REDDIT_ALLOWED_SUBREDDITS: ${subreddit}`
        });
      }
    }
  });

export type RedditAccessMode = "oauth" | "local_import" | "disabled";
export type RedditAppType = "script" | "installed";

const SUBREDDIT_NAME_PATTERN = /^[A-Za-z0-9_]{2,21}$/;

function parseAllowedSubreddits(value: string | undefined): string[] {
  if (value === undefined) {
    return [];
  }

  return value
    .split(",")
    .map((subreddit) => subreddit.trim())
    .filter((subreddit) => subreddit.length > 0);
}

export interface AppConfig {
  databaseUrl: string;
  contentCacheTtlHours: number;
  digestDefaultSize: number;
  scanIntervalMinutes: number;
  minRelevanceScore: number;
  minQualityScore: number;
  maxAdSpamRisk: number;
  redditAccessMode: RedditAccessMode;
  redditAppType: RedditAppType;
  redditAllowedSubreddits: string[];
  redditOAuth: {
    appType: RedditAppType;
    clientId: string;
    clientSecret: string | null;
    redirectUri: string | null;
    userAgent: string;
    allowedSubreddits: string[];
  } | null;
}

export type ConfigInput = Record<string, string | undefined>;

export function loadConfig(input: ConfigInput = process.env): AppConfig {
  const result = envSchema.safeParse(input);

  if (!result.success) {
    const missingOrInvalidKeys = result.error.issues
      .map((issue) => issue.path.join("."))
      .filter((key) => key.length > 0)
      .sort();

    throw new Error(
      `Invalid runtime configuration: ${[...new Set(missingOrInvalidKeys)].join(", ")}`
    );
  }

  return {
    databaseUrl: result.data.DATABASE_URL,
    contentCacheTtlHours: result.data.CONTENT_CACHE_TTL_HOURS,
    digestDefaultSize: result.data.DIGEST_DEFAULT_SIZE,
    scanIntervalMinutes: result.data.SCAN_INTERVAL_MINUTES,
    minRelevanceScore: result.data.MIN_RELEVANCE_SCORE,
    minQualityScore: result.data.MIN_QUALITY_SCORE,
    maxAdSpamRisk: result.data.MAX_AD_SPAM_RISK,
    redditAccessMode: result.data.REDDIT_ACCESS_MODE,
    redditAppType: result.data.REDDIT_APP_TYPE,
    redditAllowedSubreddits: parseAllowedSubreddits(
      result.data.REDDIT_ALLOWED_SUBREDDITS
    ),
    redditOAuth:
      result.data.REDDIT_ACCESS_MODE === "oauth"
        ? {
            appType: result.data.REDDIT_APP_TYPE,
            clientId: result.data.REDDIT_CLIENT_ID ?? "",
            clientSecret:
              result.data.REDDIT_APP_TYPE === "script"
                ? (result.data.REDDIT_CLIENT_SECRET ?? "")
                : null,
            redirectUri: result.data.REDDIT_REDIRECT_URI ?? null,
            userAgent: result.data.REDDIT_USER_AGENT ?? "",
            allowedSubreddits: parseAllowedSubreddits(
              result.data.REDDIT_ALLOWED_SUBREDDITS
            )
          }
        : null
  };
}
