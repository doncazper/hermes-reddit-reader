import { describe, expect, test } from "vitest";

import {
  createFakeRedditClient,
  redditPostFixtures
} from "../../../src/reddit/fake-reddit-client.js";

describe("IR-STEP-006 Reddit fixtures and fake client", () => {
  test("REQ-009 returns deterministic read-only subreddit listing fixtures", async () => {
    const client = createFakeRedditClient({
      listings: {
        LocalLLaMA: [redditPostFixtures.visibleLocalLlama]
      }
    });

    await expect(client.fetchSubredditPosts("LocalLLaMA")).resolves.toEqual([
      redditPostFixtures.visibleLocalLlama
    ]);
  });

  test("REQ-014 REQ-016 exposes deleted, removed, ad, referral, and low-quality fixtures", () => {
    expect(Object.keys(redditPostFixtures).sort()).toEqual([
      "affiliateReferral",
      "deletedPost",
      "lowQualityPromotion",
      "removedPost",
      "visibleLocalLlama"
    ]);
  });

  test("simulates an upstream subreddit fetch failure", async () => {
    const client = createFakeRedditClient({
      listings: {},
      failures: { OpenAI: new Error("FORBIDDEN") }
    });

    await expect(client.fetchSubredditPosts("OpenAI")).rejects.toThrow(
      /FORBIDDEN/
    );
  });
});
