import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, test } from "vitest";

import { createSqliteRepository } from "../../../src/db/sqlite-repository.js";
import { createWatchProfile } from "../../../src/profiles/watch-profile-service.js";
import {
  createFakeRedditClient,
  redditPostFixtures
} from "../../../src/reddit/fake-reddit-client.js";
import { scanCoreSubreddits } from "../../../src/scanner/scan-orchestrator.js";

const tempDirs: string[] = [];

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

function repository() {
  const dir = mkdtempSync(join(tmpdir(), "hermes-scan-"));
  tempDirs.push(dir);
  return createSqliteRepository({
    databaseUrl: `file:${join(dir, "test.db")}`
  });
}

describe("MOD-004 scan orchestrator", () => {
  test("REQ-008 REQ-030 REQ-031 scans core subreddits and records partial failures", async () => {
    const repo = repository();
    createWatchProfile(repo, {
      input: {
        user_id: "user_1",
        name: "AI Radar",
        core_subreddits: ["LocalLLaMA", "OpenAI"],
        timezone: "America/Los_Angeles",
        digest_size: 20
      },
      idGenerator: () => "profile_1",
      now: () => new Date("2026-06-07T11:00:00.000Z")
    });
    const client = createFakeRedditClient({
      listings: { LocalLLaMA: [redditPostFixtures.visibleLocalLlama] },
      failures: { OpenAI: new Error("FORBIDDEN") }
    });

    const result = await scanCoreSubreddits({
      repository: repo,
      redditClient: client,
      profileId: "profile_1",
      fetchedAt: new Date("2026-06-07T12:00:00.000Z"),
      contentCacheTtlHours: 48
    });

    expect(result).toEqual({
      profileId: "profile_1",
      status: "partial",
      fetchedCount: 1,
      errorCount: 1
    });
    expect(repo.getCandidate("t3_abc123")).not.toBeNull();
    expect(repo.getContentCache("cache_t3_abc123")).not.toBeNull();
    expect(repo.listFetchAudits().map((audit) => audit.endpointClass)).toEqual([
      "subreddit_listing",
      "subreddit_listing"
    ]);
    expect(repo.listFetchAudits()[1]).toMatchObject({
      subreddit: "OpenAI",
      errorCode: "UPSTREAM_ERROR"
    });
    repo.close();
  });

  test("REQ-029 records sanitized Reddit rate-limit metadata", async () => {
    const repo = repository();
    createWatchProfile(repo, {
      input: {
        user_id: "user_1",
        name: "AI Radar",
        core_subreddits: ["OpenAI"],
        timezone: "America/Los_Angeles",
        digest_size: 20
      },
      idGenerator: () => "profile_1",
      now: () => new Date("2026-06-07T11:00:00.000Z")
    });

    const result = await scanCoreSubreddits({
      repository: repo,
      redditClient: {
        async fetchSubredditPosts() {
          throw Object.assign(
            new Error("Reddit API request failed with status 429"),
            {
              code: "REDDIT_RATE_LIMITED",
              statusCode: 429,
              rateLimit: {
                used: 100,
                remaining: 0,
                resetSeconds: 300
              }
            }
          );
        }
      },
      profileId: "profile_1",
      fetchedAt: new Date("2026-06-07T12:00:00.000Z"),
      contentCacheTtlHours: 48
    });

    expect(result).toMatchObject({
      status: "failed",
      fetchedCount: 0,
      errorCount: 1
    });
    expect(repo.listFetchAudits()[0]).toMatchObject({
      subreddit: "OpenAI",
      statusCode: 429,
      rateLimitUsed: 100,
      rateLimitRemaining: 0,
      rateLimitResetSeconds: 300,
      errorCode: "REDDIT_RATE_LIMITED"
    });
    repo.close();
  });
});
