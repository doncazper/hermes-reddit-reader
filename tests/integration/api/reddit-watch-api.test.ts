import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, test } from "vitest";

import { createSqliteRepository } from "../../../src/db/sqlite-repository.js";
import { createWatchProfile } from "../../../src/profiles/watch-profile-service.js";
import {
  redditWatchFeedback,
  redditWatchGetDigest
} from "../../../src/api/reddit-watch-api.js";

const tempDirs: string[] = [];

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

function repository() {
  const dir = mkdtempSync(join(tmpdir(), "hermes-api-"));
  tempDirs.push(dir);
  return createSqliteRepository({ databaseUrl: `file:${join(dir, "test.db")}` });
}

describe("MOD-001 Reddit Watch API", () => {
  test("REQ-026 returns a Hermes-native plain-text digest response for the owner", () => {
    const repo = repository();
    createProfile(repo);
    repo.saveDigestRun({
      id: "digest_1",
      profileId: "profile_1",
      windowStart: new Date("2026-06-06T07:00:00.000Z"),
      windowEnd: new Date("2026-06-07T07:00:00.000Z"),
      status: "created",
      itemCount: 1,
      generatedAt: new Date("2026-06-07T07:00:00.000Z"),
      errorSummary: null
    });
    repo.saveDigestItems([
      {
        id: "item_1",
        digestRunId: "digest_1",
        candidateFullname: "t3_good",
        rank: 1,
        title: "Good post",
        subreddit: "OpenAI",
        permalink: "https://www.reddit.com/r/OpenAI/comments/good/post/",
        summary: "Good post",
        whyRelevant: ["matched_positive_topic"],
        whyQuality: ["substantive_discussion"],
        sourcePool: "core",
        createdAt: new Date("2026-06-07T07:00:00.000Z")
      }
    ]);

    expect(
      redditWatchGetDigest(repo, {
        user_id: "user_1",
        profile_id: "profile_1"
      })
    ).toEqual({
      profileId: "profile_1",
      digestId: "digest_1",
      status: "created",
      text: "1. Good post\nSubreddit: r/OpenAI\nSummary: Good post\nReasons: matched_positive_topic; substantive_discussion\nPermalink: https://www.reddit.com/r/OpenAI/comments/good/post/",
      items: [
        {
          rank: 1,
          title: "Good post",
          subreddit: "OpenAI",
          summary: "Good post",
          reasons: ["matched_positive_topic", "substantive_discussion"],
          permalink: "https://www.reddit.com/r/OpenAI/comments/good/post/"
        }
      ]
    });
    repo.close();
  });

  test("REQ-054 rejects digest access for a different user", () => {
    const repo = repository();
    createProfile(repo);

    expect(() =>
      redditWatchGetDigest(repo, {
        user_id: "user_2",
        profile_id: "profile_1"
      })
    ).toThrow(/ACCESS_DENIED/);
    repo.close();
  });

  test("REQ-027 records feedback through the Hermes-facing interface", () => {
    const repo = repository();
    createProfile(repo);

    redditWatchFeedback(repo, {
      profile_id: "profile_1",
      candidate_fullname: "t3_good",
      action: "more_like_this"
    });

    expect(repo.listFeedbackEvents("profile_1")).toHaveLength(1);
    repo.close();
  });
});

function createProfile(repo: ReturnType<typeof createSqliteRepository>) {
  createWatchProfile(repo, {
    input: {
      user_id: "user_1",
      name: "AI Radar",
      core_subreddits: ["OpenAI"],
      timezone: "America/Los_Angeles",
      digest_size: 20
    },
    idGenerator: () => "profile_1",
    now: () => new Date("2026-06-07T06:00:00.000Z")
  });
}
