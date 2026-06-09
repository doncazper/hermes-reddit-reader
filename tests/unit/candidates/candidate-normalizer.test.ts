import { describe, expect, test } from "vitest";

import { normalizeRedditPost } from "../../../src/candidates/candidate-normalizer.js";
import { redditPostFixtures } from "../../../src/reddit/fake-reddit-client.js";

describe("MOD-007 candidate normalizer", () => {
  test("REQ-009 converts a Reddit fixture into required candidate metadata", () => {
    const normalized = normalizeRedditPost({
      post: redditPostFixtures.visibleLocalLlama,
      fetchedAt: new Date("2026-06-07T12:00:00.000Z"),
      contentCacheTtlHours: 48
    });

    expect(normalized.candidate).toMatchObject({
      fullname: "t3_abc123",
      subreddit: "LocalLLaMA",
      title: "Practical notes on running a small local agent",
      canonicalUrl: "https://example.com/local-agent-notes",
      domain: "example.com",
      permalink:
        "https://www.reddit.com/r/LocalLLaMA/comments/abc123/practical_notes/",
      deletionState: "visible"
    });
    expect(normalized.candidate.createdUtc).toEqual(
      new Date("2026-06-07T06:00:00.000Z")
    );
  });

  test("REQ-011 creates a short-lived content cache with an expiry timestamp", () => {
    const normalized = normalizeRedditPost({
      post: redditPostFixtures.visibleLocalLlama,
      fetchedAt: new Date("2026-06-07T12:00:00.000Z"),
      contentCacheTtlHours: 48
    });

    expect(normalized.contentCache).toEqual({
      id: "cache_t3_abc123",
      candidateFullname: "t3_abc123",
      titleSnapshot: "Practical notes on running a small local agent",
      selftextPreview: "A concise report on local inference tradeoffs.",
      rawExcerpt: "A concise report on local inference tradeoffs.",
      contentHash:
        "Practical notes on running a small local agent:A concise report on local inference tradeoffs.",
      fetchedAt: new Date("2026-06-07T12:00:00.000Z"),
      expiresAt: new Date("2026-06-09T12:00:00.000Z")
    });
  });

  test("REQ-014 maps deleted and removed fixtures to deletion states", () => {
    expect(
      normalizeRedditPost({
        post: redditPostFixtures.deletedPost,
        fetchedAt: new Date("2026-06-07T12:00:00.000Z"),
        contentCacheTtlHours: 48
      }).candidate.deletionState
    ).toBe("deleted");
    expect(
      normalizeRedditPost({
        post: redditPostFixtures.removedPost,
        fetchedAt: new Date("2026-06-07T12:00:00.000Z"),
        contentCacheTtlHours: 48
      }).candidate.deletionState
    ).toBe("removed");
  });
});
