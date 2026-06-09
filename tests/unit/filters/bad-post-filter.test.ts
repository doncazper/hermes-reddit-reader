import { describe, expect, test } from "vitest";

import { normalizeRedditPost } from "../../../src/candidates/candidate-normalizer.js";
import { filterCandidate } from "../../../src/filters/bad-post-filter.js";
import type { UserPreference } from "../../../src/profiles/profile-schemas.js";
import { redditPostFixtures } from "../../../src/reddit/fake-reddit-client.js";

const preference: UserPreference = {
  profileId: "profile_1",
  positiveTopics: [],
  negativeTopics: ["wrapper"],
  mutedKeywords: ["airdrop"],
  mutedDomains: ["spam.example"],
  mutedSubreddits: ["MutedSub"]
};

describe("MOD-009 bad-post filter", () => {
  test("REQ-014 excludes deleted and removed candidates", () => {
    expect(filterCandidate(candidate("deletedPost"), preference)).toMatchObject({
      filterState: "excluded",
      reasons: ["deleted"]
    });
    expect(filterCandidate(candidate("removedPost"), preference)).toMatchObject({
      filterState: "excluded",
      reasons: ["removed"]
    });
  });

  test("REQ-015 excludes muted domains, muted keywords, muted subreddits, and negative topics", () => {
    expect(filterCandidate(candidate("affiliateReferral"), preference).reasons).toContain(
      "muted_domain"
    );
    expect(
      filterCandidate(
        { ...candidate("visibleLocalLlama"), title: "Airdrop discussion" },
        preference
      ).reasons
    ).toContain("muted_keyword");
    expect(
      filterCandidate(
        { ...candidate("visibleLocalLlama"), subreddit: "MutedSub" },
        preference
      ).reasons
    ).toContain("muted_subreddit");
    expect(filterCandidate(candidate("lowQualityPromotion"), preference).reasons).toContain(
      "negative_topic"
    );
  });

  test("REQ-016 excludes referral, affiliate, spam, and low-quality promotion fixtures", () => {
    expect(filterCandidate(candidate("affiliateReferral"), preference).reasons).toEqual(
      expect.arrayContaining(["referral_or_affiliate", "promotional"])
    );
    expect(filterCandidate(candidate("lowQualityPromotion"), preference)).toMatchObject({
      filterState: "excluded",
      reasons: expect.arrayContaining(["low_quality_promotion"])
    });
  });
});

function candidate(name: keyof typeof redditPostFixtures) {
  return normalizeRedditPost({
    post: redditPostFixtures[name],
    fetchedAt: new Date("2026-06-07T12:00:00.000Z"),
    contentCacheTtlHours: 48
  }).candidate;
}
