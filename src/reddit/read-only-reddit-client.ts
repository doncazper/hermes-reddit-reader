import { Buffer } from "node:buffer";

import { z } from "zod";

import {
  assertAllowedRedditListingRequest,
  buildAllowedSubredditListingPath,
  type RedditClient,
  type RedditPost
} from "./reddit-client.js";

export interface RedditOAuthConfig {
  appType: "script" | "installed";
  clientId: string;
  clientSecret: string | null;
  redirectUri?: string | null;
  userAgent: string;
  allowedSubreddits: string[];
  tokenUrl?: string;
  apiBaseUrl?: string;
  listingLimit?: number;
}

export interface RedditRateLimitMetadata {
  used: number | null;
  remaining: number | null;
  resetSeconds: number | null;
}

export interface RateLimitAwareRedditClient extends RedditClient {
  getLastRateLimit(): RedditRateLimitMetadata | null;
}

export class RedditApiError extends Error {
  readonly code:
    | "OAUTH_FAILED"
    | "REDDIT_RATE_LIMITED"
    | "FORBIDDEN"
    | "NOT_FOUND"
    | "UPSTREAM_ERROR";

  readonly statusCode: number | null;
  readonly rateLimit: RedditRateLimitMetadata;

  constructor(options: {
    code: RedditApiError["code"];
    message: string;
    statusCode?: number | null;
    rateLimit?: RedditRateLimitMetadata;
  }) {
    super(options.message);
    this.name = "RedditApiError";
    this.code = options.code;
    this.statusCode = options.statusCode ?? null;
    this.rateLimit = options.rateLimit ?? {
      used: null,
      remaining: null,
      resetSeconds: null
    };
  }
}

const tokenSchema = z.object({
  access_token: z.string().min(1),
  token_type: z.string().min(1),
  expires_in: z.number().positive()
});

const redditThingSchema = z.object({
  data: z.object({
    id: z.string(),
    name: z.string(),
    subreddit: z.string(),
    title: z.string(),
    selftext: z.string().nullable().optional(),
    url: z.string().nullable().optional(),
    permalink: z.string(),
    domain: z.string().nullable().optional(),
    created_utc: z.number(),
    score: z.number().nullable().optional(),
    num_comments: z.number().nullable().optional(),
    link_flair_text: z.string().nullable().optional(),
    over_18: z.boolean().nullable().optional(),
    spoiler: z.boolean().nullable().optional(),
    stickied: z.boolean().nullable().optional(),
    locked: z.boolean().nullable().optional(),
    removed_by_category: z.string().nullable().optional(),
    author: z.string().nullable().optional()
  })
});

const listingSchema = z.object({
  data: z.object({
    children: z.array(redditThingSchema)
  })
});

interface CachedToken {
  token: string;
  expiresAtMs: number;
}

function parseRateLimit(headers: Headers): RedditRateLimitMetadata {
  return {
    used: parseNullableHeaderNumber(headers.get("x-ratelimit-used")),
    remaining: parseNullableHeaderNumber(headers.get("x-ratelimit-remaining")),
    resetSeconds: parseNullableHeaderNumber(headers.get("x-ratelimit-reset"))
  };
}

function parseNullableHeaderNumber(value: string | null): number | null {
  if (value === null) {
    return null;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function apiErrorCodeForStatus(statusCode: number): RedditApiError["code"] {
  if (statusCode === 429) {
    return "REDDIT_RATE_LIMITED";
  }

  if (statusCode === 403) {
    return "FORBIDDEN";
  }

  if (statusCode === 404) {
    return "NOT_FOUND";
  }

  return "UPSTREAM_ERROR";
}

function mapThingToPost(thing: z.infer<typeof redditThingSchema>): RedditPost {
  return {
    id: thing.data.id,
    name: thing.data.name,
    subreddit: thing.data.subreddit,
    title: thing.data.title,
    selftext: thing.data.selftext ?? null,
    url: thing.data.url ?? null,
    permalink: thing.data.permalink.startsWith("https://www.reddit.com/")
      ? thing.data.permalink
      : `https://www.reddit.com${thing.data.permalink}`,
    domain: thing.data.domain ?? null,
    created_utc: thing.data.created_utc,
    score: thing.data.score ?? null,
    num_comments: thing.data.num_comments ?? null,
    link_flair_text: thing.data.link_flair_text ?? null,
    over_18: thing.data.over_18 ?? null,
    spoiler: thing.data.spoiler ?? null,
    stickied: thing.data.stickied ?? null,
    locked: thing.data.locked ?? null,
    removed_by_category: thing.data.removed_by_category ?? null,
    author: thing.data.author ?? null
  };
}

function assertConfiguredSubredditAllowed(
  subreddit: string,
  allowedSubreddits: string[]
): void {
  const allowed = new Set(
    allowedSubreddits.map((allowedSubreddit) => allowedSubreddit.toLowerCase())
  );

  if (!allowed.has(subreddit.toLowerCase())) {
    throw new Error(
      `Subreddit ${subreddit} is not allowlisted by REDDIT_ALLOWED_SUBREDDITS`
    );
  }
}

function buildTokenRequestBody(config: RedditOAuthConfig): string {
  if (config.appType === "installed") {
    return new URLSearchParams({
      grant_type: "https://oauth.reddit.com/grants/installed_client",
      device_id: "DO_NOT_TRACK_THIS_DEVICE",
      scope: "read"
    }).toString();
  }

  return "grant_type=client_credentials&scope=read";
}

export function createReadOnlyRedditClient(
  config: RedditOAuthConfig,
  fetchImpl: typeof fetch = fetch
): RateLimitAwareRedditClient {
  let cachedToken: CachedToken | null = null;
  let lastRateLimit: RedditRateLimitMetadata | null = null;
  const tokenUrl =
    config.tokenUrl ?? "https://www.reddit.com/api/v1/access_token";
  const apiBaseUrl = config.apiBaseUrl ?? "https://oauth.reddit.com";

  async function getAccessToken(): Promise<string> {
    const now = Date.now();
    if (cachedToken !== null && cachedToken.expiresAtMs > now) {
      return cachedToken.token;
    }

    const response = await fetchImpl(tokenUrl, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(
          `${config.clientId}:${config.clientSecret ?? ""}`
        ).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": config.userAgent
      },
      body: buildTokenRequestBody(config)
    });

    if (!response.ok) {
      throw new RedditApiError({
        code: "OAUTH_FAILED",
        message: "Reddit OAuth failed",
        statusCode: response.status
      });
    }

    const token = tokenSchema.safeParse(await response.json());

    if (!token.success) {
      throw new RedditApiError({
        code: "OAUTH_FAILED",
        message: "Reddit OAuth response was invalid",
        statusCode: response.status
      });
    }

    cachedToken = {
      token: token.data.access_token,
      expiresAtMs: now + Math.max(token.data.expires_in - 60, 1) * 1000
    };

    return cachedToken.token;
  }

  return {
    getLastRateLimit() {
      return lastRateLimit;
    },
    async fetchSubredditPosts(subreddit) {
      const request = {
        endpointClass: "subreddit_listing",
        method: "GET",
        listingType: "new",
        subreddit,
        limit: config.listingLimit
      } as const;
      assertAllowedRedditListingRequest(request);
      assertConfiguredSubredditAllowed(subreddit, config.allowedSubreddits);
      const path = buildAllowedSubredditListingPath(request);
      const accessToken = await getAccessToken();
      const response = await fetchImpl(`${apiBaseUrl}${path}`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "User-Agent": config.userAgent
        }
      });
      const rateLimit = parseRateLimit(response.headers);
      lastRateLimit = rateLimit;

      if (!response.ok) {
        throw new RedditApiError({
          code: apiErrorCodeForStatus(response.status),
          message: `Reddit API request failed with status ${response.status}`,
          statusCode: response.status,
          rateLimit
        });
      }

      const parsed = listingSchema.safeParse(await response.json());

      if (!parsed.success) {
        throw new RedditApiError({
          code: "UPSTREAM_ERROR",
          message: "Reddit listing response was invalid",
          statusCode: response.status,
          rateLimit
        });
      }

      return parsed.data.data.children.map(mapThingToPost);
    }
  };
}
