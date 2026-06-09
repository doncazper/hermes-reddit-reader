import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, test } from "vitest";

import { normalizeRedditPost } from "../../../src/candidates/candidate-normalizer.js";
import { createSqliteRepository } from "../../../src/db/sqlite-repository.js";
import { cleanupExpiredContent } from "../../../src/retention/retention-cleanup.js";
import { redditPostFixtures } from "../../../src/reddit/fake-reddit-client.js";

const tempDirs: string[] = [];

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

function repository() {
  const dir = mkdtempSync(join(tmpdir(), "hermes-retention-"));
  tempDirs.push(dir);
  return createSqliteRepository({ databaseUrl: `file:${join(dir, "test.db")}` });
}

describe("MOD-013 retention cleanup worker", () => {
  test("REQ-032 REQ-033 REQ-053 removes expired content cache records only", () => {
    const repo = repository();
    const expired = normalizeRedditPost({
      post: redditPostFixtures.visibleLocalLlama,
      fetchedAt: new Date("2026-06-05T12:00:00.000Z"),
      contentCacheTtlHours: 24
    });
    const fresh = normalizeRedditPost({
      post: {
        ...redditPostFixtures.visibleLocalLlama,
        id: "fresh",
        name: "t3_fresh",
        permalink: "https://www.reddit.com/r/LocalLLaMA/comments/fresh/post/"
      },
      fetchedAt: new Date("2026-06-07T12:00:00.000Z"),
      contentCacheTtlHours: 48
    });

    repo.saveCandidate(expired.candidate);
    repo.saveContentCache(expired.contentCache);
    repo.saveCandidate(fresh.candidate);
    repo.saveContentCache(fresh.contentCache);

    const result = cleanupExpiredContent(repo, {
      now: new Date("2026-06-07T12:00:00.000Z")
    });

    expect(result).toEqual({ deletedCount: 1 });
    expect(repo.getContentCache("cache_t3_abc123")).toBeNull();
    expect(repo.getContentCache("cache_t3_fresh")).not.toBeNull();
    repo.close();
  });
});
