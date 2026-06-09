import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, test } from "vitest";

import { normalizeRedditPost } from "../../../src/candidates/candidate-normalizer.js";
import { loadConfig } from "../../../src/config/config.js";
import { createSqliteRepository } from "../../../src/db/sqlite-repository.js";
import { createWatchProfile } from "../../../src/profiles/watch-profile-service.js";
import { redditPostFixtures } from "../../../src/reddit/fake-reddit-client.js";
import { createLocalImportRedditClient } from "../../../src/reddit/local-import-reddit-client.js";
import {
  runScheduledCleanup,
  runScheduledCycle,
  runScheduledDigest,
  runScheduledScan
} from "../../../src/scheduler/internal-scheduler-adapter.js";

const tempDirs: string[] = [];
const scheduledAt = new Date("2026-06-08T12:00:00.000Z");

const baseEnv = {
  DATABASE_URL: "file:./local.db",
  CONTENT_CACHE_TTL_HOURS: "48",
  DIGEST_DEFAULT_SIZE: "20",
  SCAN_INTERVAL_MINUTES: "360",
  MIN_RELEVANCE_SCORE: "0.35",
  MIN_QUALITY_SCORE: "0.4",
  MAX_AD_SPAM_RISK: "0.7"
};

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

function repository() {
  const dir = mkdtempSync(join(tmpdir(), "hermes-scheduler-"));
  tempDirs.push(dir);
  return createSqliteRepository({
    databaseUrl: `file:${join(dir, "test.db")}`
  });
}

function fixedClock() {
  return {
    now: () => scheduledAt
  };
}

function createProfile(repo: ReturnType<typeof createSqliteRepository>) {
  createWatchProfile(repo, {
    input: {
      user_id: "user_1",
      name: "AI Radar",
      core_subreddits: ["LocalLLaMA"],
      positive_topics: ["local agent"],
      timezone: "America/Los_Angeles",
      digest_size: 2
    },
    idGenerator: () => "profile_1",
    now: () => new Date("2026-06-08T08:00:00.000Z")
  });
}

describe("internal scheduler adapter", () => {
  test("REQ-008 runs scheduled scans through local_import access mode", async () => {
    const repo = repository();
    createProfile(repo);

    const result = await runScheduledScan({
      repository: repo,
      config: loadConfig({ ...baseEnv, REDDIT_ACCESS_MODE: "local_import" }),
      profileIds: ["profile_1"],
      clock: fixedClock(),
      redditClientOptions: {
        localImportListings: {
          LocalLLaMA: [redditPostFixtures.visibleLocalLlama]
        }
      }
    });

    expect(result).toMatchObject({
      task: "scan",
      status: "completed",
      redditAccessMode: "local_import",
      startedAt: scheduledAt,
      completedAt: scheduledAt
    });
    expect(result.profileResults).toEqual([
      expect.objectContaining({
        profileId: "profile_1",
        status: "completed",
        fetchedCount: 1,
        errorCount: 0
      })
    ]);
    expect(repo.getCandidate("t3_abc123")).not.toBeNull();
    repo.close();
  });

  test("REQ-035 keeps disabled Reddit mode explicit and offline", async () => {
    const repo = repository();
    createProfile(repo);
    let networkCalls = 0;

    const result = await runScheduledScan({
      repository: repo,
      config: loadConfig(baseEnv),
      profileIds: ["profile_1"],
      clock: fixedClock(),
      redditClientOptions: {
        fetchImpl: async () => {
          networkCalls += 1;
          return new Response(null, { status: 500 });
        }
      }
    });

    expect(result.status).toBe("failed");
    expect(result.redditAccessMode).toBe("disabled");
    expect(result.profileResults[0]).toMatchObject({
      status: "failed",
      fetchedCount: 0,
      errorCount: 1
    });
    expect(networkCalls).toBe(0);
    expect(repo.listFetchAudits()[0]).toMatchObject({
      errorCode: "UPSTREAM_ERROR"
    });
    repo.close();
  });

  test("REQ-007 scheduled scans preserve allowlist validation", async () => {
    const repo = repository();
    createProfile(repo);
    repo.saveProfileSubreddits("profile_1", ["../api/vote"]);

    const result = await runScheduledScan({
      repository: repo,
      config: loadConfig({ ...baseEnv, REDDIT_ACCESS_MODE: "local_import" }),
      profileIds: ["profile_1"],
      clock: fixedClock()
    });

    expect(result.status).toBe("failed");
    expect(repo.listFetchAudits()[0]).toMatchObject({
      subreddit: "../api/vote",
      errorMessage: "Invalid subreddit name"
    });
    repo.close();
  });

  test("REQ-022 runs scheduled digest composition with deterministic windows", async () => {
    const repo = repository();
    createProfile(repo);
    const normalized = normalizeRedditPost({
      post: {
        ...redditPostFixtures.visibleLocalLlama,
        created_utc: Date.parse("2026-06-08T10:00:00.000Z") / 1000
      },
      fetchedAt: scheduledAt,
      contentCacheTtlHours: 48
    });
    repo.saveCandidate(normalized.candidate);
    repo.saveContentCache(normalized.contentCache);

    const result = await runScheduledDigest({
      repository: repo,
      config: loadConfig({ ...baseEnv, REDDIT_ACCESS_MODE: "disabled" }),
      profileIds: ["profile_1"],
      clock: fixedClock()
    });

    expect(result).toMatchObject({
      task: "digest",
      status: "completed",
      startedAt: scheduledAt,
      completedAt: scheduledAt
    });
    expect(result.profileResults[0]).toMatchObject({
      profileId: "profile_1",
      status: "completed",
      itemCount: 1,
      windowStart: new Date("2026-06-07T12:00:00.000Z"),
      windowEnd: scheduledAt
    });
    const latestDigest = repo.getLatestDigestRun("profile_1");
    expect(latestDigest).toMatchObject({
      windowStart: new Date("2026-06-07T12:00:00.000Z"),
      windowEnd: scheduledAt,
      generatedAt: scheduledAt
    });
    expect(repo.listDigestItems(latestDigest!.id)).toHaveLength(1);
    repo.close();
  });

  test("REQ-032 REQ-053 runs scheduled cleanup", async () => {
    const repo = repository();
    createProfile(repo);
    const normalized = normalizeRedditPost({
      post: redditPostFixtures.visibleLocalLlama,
      fetchedAt: new Date("2026-06-07T00:00:00.000Z"),
      contentCacheTtlHours: 1
    });
    repo.saveCandidate(normalized.candidate);
    repo.saveContentCache(normalized.contentCache);

    const result = runScheduledCleanup({
      repository: repo,
      clock: fixedClock()
    });

    expect(result).toEqual({
      task: "cleanup",
      status: "completed",
      startedAt: scheduledAt,
      completedAt: scheduledAt,
      deletedCount: 1,
      errors: []
    });
    expect(repo.getContentCache("cache_t3_abc123")).toBeNull();
    repo.close();
  });

  test("REQ-030 scheduled cycle reports failures and still runs cleanup", async () => {
    const repo = repository();
    createProfile(repo);
    const normalized = normalizeRedditPost({
      post: redditPostFixtures.visibleLocalLlama,
      fetchedAt: new Date("2026-06-07T00:00:00.000Z"),
      contentCacheTtlHours: 1
    });
    repo.saveCandidate(normalized.candidate);
    repo.saveContentCache(normalized.contentCache);

    const result = await runScheduledCycle({
      repository: repo,
      config: loadConfig(baseEnv),
      profileIds: ["profile_1"],
      clock: fixedClock(),
      services: {
        async scanCoreSubreddits() {
          throw new Error("scan service unavailable");
        }
      }
    });

    expect(result.status).toBe("partial");
    expect(result.scan).toMatchObject({
      task: "scan",
      status: "failed",
      errors: ["scan service unavailable"]
    });
    expect(result.cleanup).toMatchObject({
      task: "cleanup",
      status: "completed",
      deletedCount: 1
    });
    expect(repo.getContentCache("cache_t3_abc123")).toBeNull();
    repo.close();
  });

  test("REQ-034 scheduler-facing Reddit client exposes no write methods", () => {
    const client = createLocalImportRedditClient({ listings: {} });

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
});
