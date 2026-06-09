import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, test } from "vitest";

import { composeDigest } from "../../../src/digests/digest-composer.js";
import { createSqliteRepository } from "../../../src/db/sqlite-repository.js";
import { filterCandidate } from "../../../src/filters/bad-post-filter.js";
import { redditWatchFeedback, redditWatchGetDigest } from "../../../src/api/reddit-watch-api.js";
import { createWatchProfile } from "../../../src/profiles/watch-profile-service.js";
import {
  createFakeRedditClient,
  redditPostFixtures
} from "../../../src/reddit/fake-reddit-client.js";
import { cleanupExpiredContent } from "../../../src/retention/retention-cleanup.js";
import { scanCoreSubreddits } from "../../../src/scanner/scan-orchestrator.js";
import { scoreCandidate } from "../../../src/scoring/candidate-scoring.js";

const tempDirs: string[] = [];

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("REQ-046 end-to-end MVP workflow", () => {
  test("runs one profile through scan, score, digest, retrieval, feedback, and cleanup for three subreddits", async () => {
    const dir = mkdtempSync(join(tmpdir(), "hermes-e2e-"));
    tempDirs.push(dir);
    const repo = createSqliteRepository({ databaseUrl: `file:${join(dir, "test.db")}` });

    createWatchProfile(repo, {
      input: {
        user_id: "user_1",
        name: "AI Radar",
        core_subreddits: ["LocalLLaMA", "OpenAI", "MachineLearning"],
        positive_topics: ["local agent", "benchmark", "paper"],
        negative_topics: ["wrapper"],
        muted_domains: ["spam.example"],
        timezone: "America/Los_Angeles",
        digest_size: 3
      },
      idGenerator: () => "profile_1",
      now: () => new Date("2026-06-07T06:00:00.000Z")
    });

    const client = createFakeRedditClient({
      listings: {
        LocalLLaMA: [redditPostFixtures.visibleLocalLlama],
        OpenAI: [
          {
            ...redditPostFixtures.visibleLocalLlama,
            id: "openai_good",
            name: "t3_openai_good",
            subreddit: "OpenAI",
            title: "OpenAI agent benchmark notes",
            permalink:
              "https://www.reddit.com/r/OpenAI/comments/openai_good/post/",
            url: "https://example.com/openai-agent-benchmark",
            domain: "example.com"
          },
          redditPostFixtures.affiliateReferral
        ],
        MachineLearning: [
          {
            ...redditPostFixtures.visibleLocalLlama,
            id: "ml_good",
            name: "t3_ml_good",
            subreddit: "MachineLearning",
            title: "Paper discussion for local inference",
            permalink: "https://www.reddit.com/r/MachineLearning/comments/ml_good/post/",
            url: "https://example.com/ml-paper",
            domain: "example.com"
          }
        ]
      }
    });

    await scanCoreSubreddits({
      repository: repo,
      redditClient: client,
      profileId: "profile_1",
      fetchedAt: new Date("2026-06-07T12:00:00.000Z"),
      contentCacheTtlHours: 48
    });

    const candidates = repo.listCandidates();
    const preference = repo.getUserPreference("profile_1");
    expect(preference).not.toBeNull();

    const scores = candidates.map((candidate) =>
      scoreCandidate({
        profileId: "profile_1",
        candidate,
        preference: preference!,
        filter: filterCandidate(candidate, preference!),
        seenCanonicalUrls: new Set(),
        scoredAt: new Date("2026-06-07T12:30:00.000Z")
      })
    );
    const digest = composeDigest({
      profileId: "profile_1",
      digestSize: 3,
      windowStart: new Date("2026-06-06T07:00:00.000Z"),
      windowEnd: new Date("2026-06-07T07:00:00.000Z"),
      generatedAt: new Date("2026-06-07T13:00:00.000Z"),
      candidates,
      scores,
      minFinalScore: 0.5
    });
    repo.saveDigestRun(digest.run);
    repo.saveDigestItems(digest.items);

    const retrieved = redditWatchGetDigest(repo, {
      user_id: "user_1",
      profile_id: "profile_1"
    });
    redditWatchFeedback(repo, {
      profile_id: "profile_1",
      candidate_fullname: retrieved.items[0]?.permalink.includes("openai_good")
        ? "t3_openai_good"
        : "t3_abc123",
      action: "more_like_this"
    });
    const cleanup = cleanupExpiredContent(repo, {
      now: new Date("2026-06-07T13:00:00.000Z")
    });

    expect(repo.listProfileSubreddits("profile_1")).toHaveLength(3);
    expect(retrieved.items).toHaveLength(3);
    expect(retrieved.text).toContain("Permalink:");
    expect(repo.listFeedbackEvents("profile_1")).toHaveLength(1);
    expect(cleanup.deletedCount).toBe(0);
    repo.close();
  });
});
