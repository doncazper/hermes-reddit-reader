import { describe, expect, test } from "vitest";

import { loadConfig } from "../../../src/config/config.js";

const baseEnv = {
  DATABASE_URL: "file:./local.db",
  CONTENT_CACHE_TTL_HOURS: "48",
  DIGEST_DEFAULT_SIZE: "20",
  SCAN_INTERVAL_MINUTES: "360",
  MIN_RELEVANCE_SCORE: "0.35",
  MIN_QUALITY_SCORE: "0.4",
  MAX_AD_SPAM_RISK: "0.7"
};

describe("REQ-052 configuration loading", () => {
  test("loads typed MVP defaults from environment variables", () => {
    const config = loadConfig(baseEnv);

    expect(config).toEqual({
      databaseUrl: "file:./local.db",
      contentCacheTtlHours: 48,
      digestDefaultSize: 20,
      scanIntervalMinutes: 360,
      minRelevanceScore: 0.35,
      minQualityScore: 0.4,
      maxAdSpamRisk: 0.7,
      redditAccessMode: "disabled",
      redditAppType: "script",
      redditAllowedSubreddits: [],
      redditOAuth: null
    });
  });

  test("REQ-038 REQ-039 loads script OAuth settings only when live Reddit access is enabled", () => {
    const config = loadConfig({
      ...baseEnv,
      REDDIT_ACCESS_MODE: "oauth",
      REDDIT_APP_TYPE: "script",
      REDDIT_CLIENT_ID: "client-id",
      REDDIT_CLIENT_SECRET: "client-secret",
      REDDIT_USER_AGENT: "hermes-reddit-reader/0.1",
      REDDIT_ALLOWED_SUBREDDITS: "LocalLLaMA, OpenAI"
    });

    expect(config.redditAccessMode).toBe("oauth");
    expect(config.redditAppType).toBe("script");
    expect(config.redditAllowedSubreddits).toEqual(["LocalLLaMA", "OpenAI"]);
    expect(config.redditOAuth).toEqual({
      appType: "script",
      clientId: "client-id",
      clientSecret: "client-secret",
      redirectUri: null,
      userAgent: "hermes-reddit-reader/0.1",
      allowedSubreddits: ["LocalLLaMA", "OpenAI"]
    });
  });

  test("REQ-038 REQ-039 loads installed OAuth settings without requiring a client secret", () => {
    const config = loadConfig({
      ...baseEnv,
      REDDIT_ACCESS_MODE: "oauth",
      REDDIT_APP_TYPE: "installed",
      REDDIT_CLIENT_ID: "client-id",
      REDDIT_CLIENT_SECRET: "",
      REDDIT_REDIRECT_URI: "http://localhost:8765/reddit/callback",
      REDDIT_USER_AGENT: "hermes-reddit-reader/0.1",
      REDDIT_ALLOWED_SUBREDDITS: "announcements"
    });

    expect(config.redditOAuth).toEqual({
      appType: "installed",
      clientId: "client-id",
      clientSecret: null,
      redirectUri: "http://localhost:8765/reddit/callback",
      userAgent: "hermes-reddit-reader/0.1",
      allowedSubreddits: ["announcements"]
    });
  });

  test("REQ-038 rejects OAuth mode when required OAuth config is missing", () => {
    expect(() =>
      loadConfig({
        ...baseEnv,
        REDDIT_ACCESS_MODE: "oauth"
      })
    ).toThrow(/REDDIT_CLIENT_ID/);
  });

  test("REQ-007 rejects OAuth mode without configured allowed subreddits", () => {
    expect(() =>
      loadConfig({
        ...baseEnv,
        REDDIT_ACCESS_MODE: "oauth",
        REDDIT_CLIENT_ID: "client-id",
        REDDIT_CLIENT_SECRET: "client-secret",
        REDDIT_USER_AGENT: "hermes-reddit-reader/0.1"
      })
    ).toThrow(/REDDIT_ALLOWED_SUBREDDITS/);
  });

  test("REQ-038 rejects script OAuth mode without a client secret", () => {
    expect(() =>
      loadConfig({
        ...baseEnv,
        REDDIT_ACCESS_MODE: "oauth",
        REDDIT_APP_TYPE: "script",
        REDDIT_CLIENT_ID: "client-id",
        REDDIT_USER_AGENT: "hermes-reddit-reader/0.1",
        REDDIT_ALLOWED_SUBREDDITS: "LocalLLaMA"
      })
    ).toThrow(/REDDIT_CLIENT_SECRET/);
  });

  test("REQ-038 rejects installed OAuth mode without a redirect URI", () => {
    expect(() =>
      loadConfig({
        ...baseEnv,
        REDDIT_ACCESS_MODE: "oauth",
        REDDIT_APP_TYPE: "installed",
        REDDIT_CLIENT_ID: "client-id",
        REDDIT_USER_AGENT: "hermes-reddit-reader/0.1",
        REDDIT_ALLOWED_SUBREDDITS: "announcements"
      })
    ).toThrow(/REDDIT_REDIRECT_URI/);
  });

  test("REQ-052 rejects invalid Reddit access modes", () => {
    expect(() =>
      loadConfig({
        ...baseEnv,
        REDDIT_ACCESS_MODE: "scrape"
      })
    ).toThrow(/REDDIT_ACCESS_MODE/);
  });

  test("rejects missing required configuration without exposing secrets", () => {
    expect(() => loadConfig({})).toThrow(/DATABASE_URL/);
  });
});
