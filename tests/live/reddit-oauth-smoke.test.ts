import { describe, expect, test } from "vitest";

import { loadConfig } from "../../src/config/config.js";
import { createRedditClientFromConfig } from "../../src/reddit/reddit-client-factory.js";
import type { RateLimitAwareRedditClient } from "../../src/reddit/read-only-reddit-client.js";
import { getRedditLiveSmokeGate } from "./reddit-live-smoke-gate.js";

const gate = getRedditLiveSmokeGate();
const describeLive = gate.shouldRun ? describe : describe.skip;

describeLive(
  `[live_reddit] Reddit OAuth smoke${gate.shouldRun ? "" : ` skipped: ${gate.reason}`}`,
  () => {
    test("REQ-006 REQ-007 REQ-029 authenticates through the runtime factory and reads only the allowed listing path", async () => {
      const config = loadConfig({
        DATABASE_URL: "file:./live-smoke.db",
        CONTENT_CACHE_TTL_HOURS: "48",
        DIGEST_DEFAULT_SIZE: "20",
        SCAN_INTERVAL_MINUTES: "360",
        MIN_RELEVANCE_SCORE: "0.35",
        MIN_QUALITY_SCORE: "0.4",
        MAX_AD_SPAM_RISK: "0.7",
        REDDIT_ACCESS_MODE: "oauth",
        REDDIT_APP_TYPE: process.env.REDDIT_APP_TYPE,
        REDDIT_CLIENT_ID: process.env.REDDIT_CLIENT_ID,
        REDDIT_CLIENT_SECRET: process.env.REDDIT_CLIENT_SECRET,
        REDDIT_REDIRECT_URI: process.env.REDDIT_REDIRECT_URI,
        REDDIT_USER_AGENT: process.env.REDDIT_USER_AGENT,
        REDDIT_ALLOWED_SUBREDDITS: process.env.REDDIT_ALLOWED_SUBREDDITS
      });
      const client = createRedditClientFromConfig(config);

      await expect(
        client.fetchSubredditPosts(gate.subreddit)
      ).resolves.toEqual(expect.any(Array));
      const rateLimit = (
        client as RateLimitAwareRedditClient
      ).getLastRateLimit();
      expect(rateLimit).not.toBeNull();
      for (const value of Object.values(rateLimit ?? {})) {
        expect(value === null || typeof value === "number").toBe(true);
      }
      await expect(client.fetchSubredditPosts("../api/vote")).rejects.toThrow(
        /Invalid subreddit name/
      );
      for (const writeMethod of [
        "post",
        "comment",
        "vote",
        "subscribe",
        "message",
        "delete",
        "moderate"
      ]) {
        expect(writeMethod in client).toBe(false);
      }
    });
  }
);
