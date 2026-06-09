import { describe, expect, test } from "vitest";

import { composeDigest } from "../../../src/digests/digest-composer.js";
import type { RedditCandidateRecord } from "../../../src/db/sqlite-repository.js";
import type { CandidateScoreRecord } from "../../../src/scoring/candidate-scoring.js";

describe("MOD-011 digest composer", () => {
  test("REQ-021 REQ-022 skips low-quality filler and creates a daily digest window", () => {
    const digest = composeDigest({
      profileId: "profile_1",
      digestSize: 2,
      windowStart: new Date("2026-06-06T07:00:00.000Z"),
      windowEnd: new Date("2026-06-07T07:00:00.000Z"),
      generatedAt: new Date("2026-06-07T07:00:00.000Z"),
      candidates: [candidate("t3_good", "Good post"), candidate("t3_bad", "Bad post")],
      scores: [
        score("t3_good", 0.9, "eligible"),
        score("t3_bad", 0.2, "excluded")
      ],
      minFinalScore: 0.5
    });

    expect(digest.run).toMatchObject({
      id: "digest_profile_1_2026-06-07T07:00:00.000Z",
      profileId: "profile_1",
      status: "created",
      itemCount: 1
    });
    expect(digest.items).toHaveLength(1);
    expect(digest.items[0]?.candidateFullname).toBe("t3_good");
  });

  test("REQ-023 REQ-024 REQ-025 includes required item fields, reasons, and permalink", () => {
    const digest = composeDigest({
      profileId: "profile_1",
      digestSize: 1,
      windowStart: new Date("2026-06-06T07:00:00.000Z"),
      windowEnd: new Date("2026-06-07T07:00:00.000Z"),
      generatedAt: new Date("2026-06-07T07:00:00.000Z"),
      candidates: [candidate("t3_good", "Good post")],
      scores: [score("t3_good", 0.9, "eligible")],
      minFinalScore: 0.5
    });

    expect(digest.items[0]).toMatchObject({
      id: "digest_item_t3_good",
      rank: 1,
      title: "Good post",
      subreddit: "OpenAI",
      permalink: "https://www.reddit.com/r/OpenAI/comments/t3_good/post/",
      summary: "Good post",
      whyRelevant: ["matched_positive_topic"],
      whyQuality: ["substantive_discussion"],
      sourcePool: "core"
    });
  });
});

function candidate(fullname: string, title: string): RedditCandidateRecord {
  return {
    fullname,
    subreddit: "OpenAI",
    title,
    url: null,
    canonicalUrl: null,
    domain: null,
    permalink: `https://www.reddit.com/r/OpenAI/comments/${fullname}/post/`,
    createdUtc: new Date("2026-06-07T06:00:00.000Z"),
    score: 100,
    numComments: 20,
    flair: null,
    over18: false,
    spoiler: false,
    stickied: false,
    locked: false,
    deletionState: "visible",
    firstSeenAt: new Date("2026-06-07T06:30:00.000Z"),
    lastSeenAt: new Date("2026-06-07T06:30:00.000Z")
  };
}

function score(
  candidateFullname: string,
  finalScore: number,
  filterState: CandidateScoreRecord["filterState"]
): CandidateScoreRecord {
  return {
    id: `score_${candidateFullname}`,
    profileId: "profile_1",
    candidateFullname,
    relevanceScore: finalScore,
    qualityScore: finalScore,
    adSpamRisk: 0,
    noveltyScore: 1,
    finalScore,
    filterState,
    filterReasons: filterState === "eligible" ? [] : ["low_quality_promotion"],
    scoringReasons: ["matched_positive_topic", "substantive_discussion"],
    scoredAt: new Date("2026-06-07T06:45:00.000Z")
  };
}
