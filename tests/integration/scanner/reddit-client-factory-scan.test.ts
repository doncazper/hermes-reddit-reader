import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, test } from "vitest";

import { loadConfig } from "../../../src/config/config.js";
import { createSqliteRepository } from "../../../src/db/sqlite-repository.js";
import { createWatchProfile } from "../../../src/profiles/watch-profile-service.js";
import {
  createRedditClientFromConfig,
  createDisabledRedditClient
} from "../../../src/reddit/reddit-client-factory.js";
import { redditPostFixtures } from "../../../src/reddit/fake-reddit-client.js";
import { scanCoreSubreddits } from "../../../src/scanner/scan-orchestrator.js";

const tempDirs: string[] = [];

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

function repository() {
  const dir = mkdtempSync(join(tmpdir(), "hermes-factory-scan-"));
  tempDirs.push(dir);
  return createSqliteRepository({
    databaseUrl: `file:${join(dir, "test.db")}`
  });
}

const baseEnv = {
  DATABASE_URL: "file:./local.db",
  CONTENT_CACHE_TTL_HOURS: "48",
  DIGEST_DEFAULT_SIZE: "20",
  SCAN_INTERVAL_MINUTES: "360",
  MIN_RELEVANCE_SCORE: "0.35",
  MIN_QUALITY_SCORE: "0.4",
  MAX_AD_SPAM_RISK: "0.7"
};

describe("Reddit client factory scanner integration", () => {
  test("REQ-008 uses factory-created local_import client without scanner rewrites", async () => {
    const repo = repository();
    createWatchProfile(repo, {
      input: {
        user_id: "user_1",
        name: "AI Radar",
        core_subreddits: ["LocalLLaMA"],
        timezone: "America/Los_Angeles",
        digest_size: 20
      },
      idGenerator: () => "profile_1",
      now: () => new Date("2026-06-07T11:00:00.000Z")
    });
    const client = createRedditClientFromConfig(
      loadConfig({ ...baseEnv, REDDIT_ACCESS_MODE: "local_import" }),
      {
        localImportListings: {
          LocalLLaMA: [redditPostFixtures.visibleLocalLlama]
        }
      }
    );

    const result = await scanCoreSubreddits({
      repository: repo,
      redditClient: client,
      profileId: "profile_1",
      fetchedAt: new Date("2026-06-07T12:00:00.000Z"),
      contentCacheTtlHours: 48
    });

    expect(result).toMatchObject({ status: "completed", fetchedCount: 1 });
    expect(repo.getCandidate("t3_abc123")).not.toBeNull();
    repo.close();
  });

  test("REQ-035 disabled client performs no Reddit access when scanner invokes it", async () => {
    const client = createDisabledRedditClient();

    await expect(client.fetchSubredditPosts("OpenAI")).rejects.toThrow(
      /disabled/
    );
  });
});
