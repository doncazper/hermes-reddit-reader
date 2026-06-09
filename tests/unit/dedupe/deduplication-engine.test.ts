import { describe, expect, test } from "vitest";

import { deduplicateCandidates } from "../../../src/dedupe/deduplication-engine.js";
import type { RedditCandidateRecord } from "../../../src/db/sqlite-repository.js";

describe("MOD-008 deduplication engine", () => {
  test("REQ-012 deduplicates candidates by fullname and canonical URL", () => {
    const candidates = [
      candidate({ fullname: "t3_a", canonicalUrl: "https://example.com/a", score: 5 }),
      candidate({ fullname: "t3_a", canonicalUrl: "https://example.com/a", score: 50 }),
      candidate({ fullname: "t3_b", canonicalUrl: "https://example.com/a", score: 10 })
    ];

    const result = deduplicateCandidates(candidates);

    expect(result.canonicalCandidates).toHaveLength(1);
    expect(result.canonicalCandidates[0]?.fullname).toBe("t3_a");
    expect(result.records.map((record) => record.duplicateType)).toEqual([
      "fullname",
      "fullname",
      "canonical_url"
    ]);
  });

  test("REQ-013 deduplicates by similar normalized title", () => {
    const candidates = [
      candidate({
        fullname: "t3_a",
        canonicalUrl: null,
        title: "OpenAI releases a useful agent benchmark",
        score: 20
      }),
      candidate({
        fullname: "t3_b",
        canonicalUrl: null,
        title: "openai release useful agent benchmark!",
        score: 50
      })
    ];

    const result = deduplicateCandidates(candidates);

    expect(result.canonicalCandidates).toHaveLength(1);
    expect(result.canonicalCandidates[0]?.fullname).toBe("t3_b");
    expect(result.records).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          candidateFullname: "t3_a",
          duplicateType: "title_similarity",
          isCanonical: false
        }),
        expect.objectContaining({
          candidateFullname: "t3_b",
          duplicateType: "title_similarity",
          isCanonical: true
        })
      ])
    );
  });
});

function candidate(
  overrides: Partial<RedditCandidateRecord>
): RedditCandidateRecord {
  return {
    fullname: "t3_default",
    subreddit: "OpenAI",
    title: "Default title",
    url: null,
    canonicalUrl: null,
    domain: null,
    permalink: "https://www.reddit.com/r/OpenAI/comments/default/post/",
    createdUtc: new Date("2026-06-07T10:00:00.000Z"),
    score: 1,
    numComments: 1,
    flair: null,
    over18: false,
    spoiler: false,
    stickied: false,
    locked: false,
    deletionState: "visible",
    firstSeenAt: new Date("2026-06-07T12:00:00.000Z"),
    lastSeenAt: new Date("2026-06-07T12:00:00.000Z"),
    ...overrides
  };
}
