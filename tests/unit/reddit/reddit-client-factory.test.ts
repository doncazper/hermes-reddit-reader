import { describe, expect, test } from "vitest";

import { loadConfig } from "../../../src/config/config.js";
import { redditPostFixtures } from "../../../src/reddit/fake-reddit-client.js";
import { createRedditClientFromConfig } from "../../../src/reddit/reddit-client-factory.js";

const baseEnv = {
  DATABASE_URL: "file:./local.db",
  CONTENT_CACHE_TTL_HOURS: "48",
  DIGEST_DEFAULT_SIZE: "20",
  SCAN_INTERVAL_MINUTES: "360",
  MIN_RELEVANCE_SCORE: "0.35",
  MIN_QUALITY_SCORE: "0.4",
  MAX_AD_SPAM_RISK: "0.7"
};

describe("Reddit runtime client factory", () => {
  test("REQ-006 REQ-038 selects OAuth mode using configured credentials", async () => {
    const requests: string[] = [];
    const fetchImpl: typeof fetch = async (input) => {
      const url = String(input);
      requests.push(url);

      if (url === "https://www.reddit.com/api/v1/access_token") {
        return new Response(
          JSON.stringify({
            access_token: "test-token",
            token_type: "bearer",
            expires_in: 3600
          }),
          { status: 200 }
        );
      }

      return new Response(JSON.stringify({ data: { children: [] } }), {
        status: 200
      });
    };
    const config = loadConfig({
      ...baseEnv,
      REDDIT_ACCESS_MODE: "oauth",
      REDDIT_APP_TYPE: "script",
      REDDIT_CLIENT_ID: "client-id",
      REDDIT_CLIENT_SECRET: "client-secret",
      REDDIT_USER_AGENT: "hermes-reddit-reader/0.1",
      REDDIT_ALLOWED_SUBREDDITS: "LocalLLaMA"
    });
    const client = createRedditClientFromConfig(config, { fetchImpl });

    await expect(client.fetchSubredditPosts("LocalLLaMA")).resolves.toEqual([]);
    expect(requests).toEqual([
      "https://www.reddit.com/api/v1/access_token",
      "https://oauth.reddit.com/r/LocalLLaMA/new.json?limit=25"
    ]);
  });

  test("REQ-006 REQ-038 selects installed OAuth mode without a client secret", async () => {
    const requests: string[] = [];
    const fetchImpl: typeof fetch = async (input) => {
      const url = String(input);
      requests.push(url);

      if (url === "https://www.reddit.com/api/v1/access_token") {
        return new Response(
          JSON.stringify({
            access_token: "test-token",
            token_type: "bearer",
            expires_in: 3600
          }),
          { status: 200 }
        );
      }

      return new Response(JSON.stringify({ data: { children: [] } }), {
        status: 200
      });
    };
    const config = loadConfig({
      ...baseEnv,
      REDDIT_ACCESS_MODE: "oauth",
      REDDIT_APP_TYPE: "installed",
      REDDIT_CLIENT_ID: "installed-client-id",
      REDDIT_CLIENT_SECRET: "",
      REDDIT_REDIRECT_URI: "http://localhost:8765/reddit/callback",
      REDDIT_USER_AGENT: "hermes-reddit-reader/0.1",
      REDDIT_ALLOWED_SUBREDDITS: "announcements"
    });
    const client = createRedditClientFromConfig(config, { fetchImpl });

    await expect(client.fetchSubredditPosts("announcements")).resolves.toEqual(
      []
    );
    expect(requests).toEqual([
      "https://www.reddit.com/api/v1/access_token",
      "https://oauth.reddit.com/r/announcements/new.json?limit=25"
    ]);
  });

  test("REQ-035 selects local_import mode without live Reddit access", async () => {
    let networkCalls = 0;
    const config = loadConfig({
      ...baseEnv,
      REDDIT_ACCESS_MODE: "local_import"
    });
    const client = createRedditClientFromConfig(config, {
      fetchImpl: async () => {
        networkCalls += 1;
        return new Response(null, { status: 500 });
      },
      localImportListings: {
        LocalLLaMA: [redditPostFixtures.visibleLocalLlama]
      }
    });

    await expect(client.fetchSubredditPosts("LocalLLaMA")).resolves.toEqual([
      redditPostFixtures.visibleLocalLlama
    ]);
    expect(networkCalls).toBe(0);
  });

  test("REQ-035 selects disabled mode by default and performs no Reddit access", async () => {
    let networkCalls = 0;
    const config = loadConfig(baseEnv);
    const client = createRedditClientFromConfig(config, {
      fetchImpl: async () => {
        networkCalls += 1;
        return new Response(null, { status: 500 });
      }
    });

    await expect(client.fetchSubredditPosts("OpenAI")).rejects.toThrow(
      /disabled/
    );
    expect(networkCalls).toBe(0);
  });

  test("REQ-007 enforces allowlist validation through the scanner-facing client interface", async () => {
    const config = loadConfig({
      ...baseEnv,
      REDDIT_ACCESS_MODE: "local_import"
    });
    const client = createRedditClientFromConfig(config, {
      localImportListings: {}
    });

    await expect(client.fetchSubredditPosts("../api/vote")).rejects.toThrow(
      /Invalid subreddit name/
    );
  });
});
