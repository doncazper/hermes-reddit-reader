import { describe, expect, test } from "vitest";

import { normalizeRedditPost } from "../../../src/candidates/candidate-normalizer.js";
import { filterCandidate } from "../../../src/filters/bad-post-filter.js";
import type { UserPreference } from "../../../src/profiles/profile-schemas.js";
import { redditPostFixtures } from "../../../src/reddit/fake-reddit-client.js";
import { scoreCandidate } from "../../../src/scoring/candidate-scoring.js";

const preference: UserPreference = {
  profileId: "profile_1",
  positiveTopics: ["local agent", "inference"],
  negativeTopics: ["wrapper"],
  mutedKeywords: [],
  mutedDomains: [],
  mutedSubreddits: []
};

describe("MOD-010 candidate scoring", () => {
  test("REQ-017 REQ-018 REQ-019 REQ-020 scores an eligible candidate with reasons", () => {
    const candidate = normalized("visibleLocalLlama");
    const filter = filterCandidate(candidate, preference);

    const score = scoreCandidate({
      profileId: "profile_1",
      candidate,
      preference,
      filter,
      seenCanonicalUrls: new Set(),
      scoredAt: new Date("2026-06-07T12:00:00.000Z")
    });

    expect(score).toMatchObject({
      profileId: "profile_1",
      candidateFullname: "t3_abc123",
      relevanceScore: 0.8,
      qualityScore: 0.9,
      adSpamRisk: 0,
      noveltyScore: 1,
      filterState: "eligible"
    });
    expect(score.finalScore).toBeGreaterThanOrEqual(0.8);
    expect(score.scoringReasons).toEqual(
      expect.arrayContaining(["matched_positive_topic", "substantive_discussion"])
    );
  });

  test("REQ-019 REQ-020 drives filtered promotion below digest eligibility", () => {
    const candidate = normalized("lowQualityPromotion");
    const filter = filterCandidate(candidate, preference);

    const score = scoreCandidate({
      profileId: "profile_1",
      candidate,
      preference,
      filter,
      seenCanonicalUrls: new Set(),
      scoredAt: new Date("2026-06-07T12:00:00.000Z")
    });

    expect(score.filterState).toBe("excluded");
    expect(score.adSpamRisk).toBeGreaterThanOrEqual(0.8);
    expect(score.finalScore).toBe(0);
  });
});

function normalized(name: keyof typeof redditPostFixtures) {
  return normalizeRedditPost({
    post: redditPostFixtures[name],
    fetchedAt: new Date("2026-06-07T12:00:00.000Z"),
    contentCacheTtlHours: 48
  }).candidate;
}
