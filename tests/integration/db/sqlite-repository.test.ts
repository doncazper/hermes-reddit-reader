import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, test } from "vitest";

import { createSqliteRepository } from "../../../src/db/sqlite-repository.js";

const tempDirs: string[] = [];

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

function tempDatabaseUrl(): string {
  const dir = mkdtempSync(join(tmpdir(), "hermes-reddit-reader-"));
  tempDirs.push(dir);
  return `file:${join(dir, "test.db")}`;
}

describe("MOD-014 repository persistence", () => {
  test("REQ-010 persists candidate metadata across repository reopen", () => {
    const databaseUrl = tempDatabaseUrl();
    const repository = createSqliteRepository({ databaseUrl });

    repository.saveCandidate({
      fullname: "t3_candidate",
      subreddit: "LocalLLaMA",
      title: "Useful local inference notes",
      url: "https://example.com/post",
      canonicalUrl: "https://example.com/post",
      domain: "example.com",
      permalink: "https://www.reddit.com/r/LocalLLaMA/comments/abc/post/",
      createdUtc: new Date("2026-06-07T10:00:00.000Z"),
      score: 42,
      numComments: 12,
      flair: "Discussion",
      over18: false,
      spoiler: false,
      stickied: false,
      locked: false,
      deletionState: "visible",
      firstSeenAt: new Date("2026-06-07T11:00:00.000Z"),
      lastSeenAt: new Date("2026-06-07T11:00:00.000Z")
    });
    repository.close();

    const reopened = createSqliteRepository({ databaseUrl });
    expect(reopened.getCandidate("t3_candidate")).toMatchObject({
      fullname: "t3_candidate",
      subreddit: "LocalLLaMA",
      title: "Useful local inference notes",
      deletionState: "visible"
    });
    reopened.close();
  });

  test("REQ-031 records sanitized fetch audit metadata", () => {
    const repository = createSqliteRepository({ databaseUrl: tempDatabaseUrl() });

    repository.saveFetchAudit({
      id: "audit_1",
      profileId: "profile_1",
      endpointClass: "subreddit_listing",
      subreddit: "OpenAI",
      statusCode: 200,
      rateLimitUsed: 1,
      rateLimitRemaining: 99,
      rateLimitResetSeconds: 60,
      errorCode: null,
      errorMessage: null,
      startedAt: new Date("2026-06-07T11:00:00.000Z"),
      completedAt: new Date("2026-06-07T11:00:01.000Z")
    });

    expect(repository.listFetchAudits()).toEqual([
      {
        id: "audit_1",
        profileId: "profile_1",
        endpointClass: "subreddit_listing",
        subreddit: "OpenAI",
        statusCode: 200,
        rateLimitUsed: 1,
        rateLimitRemaining: 99,
        rateLimitResetSeconds: 60,
        errorCode: null,
        errorMessage: null,
        startedAt: new Date("2026-06-07T11:00:00.000Z"),
        completedAt: new Date("2026-06-07T11:00:01.000Z")
      }
    ]);

    repository.close();
  });

  test("REQ-050 persists preferences and feedback as durable metadata", () => {
    const databaseUrl = tempDatabaseUrl();
    const repository = createSqliteRepository({ databaseUrl });

    repository.saveUser({
      id: "user_1",
      createdAt: new Date("2026-06-07T09:00:00.000Z"),
      updatedAt: new Date("2026-06-07T09:00:00.000Z")
    });
    repository.saveWatchProfile({
      id: "profile_1",
      userId: "user_1",
      name: "AI Radar",
      cadence: "daily",
      timezone: "America/Los_Angeles",
      digestSize: 20,
      isActive: true,
      createdAt: new Date("2026-06-07T09:00:00.000Z"),
      updatedAt: new Date("2026-06-07T09:00:00.000Z")
    });
    repository.saveUserPreference({
      profileId: "profile_1",
      positiveTopics: ["agents"],
      negativeTopics: ["hype"],
      mutedKeywords: ["airdrop"],
      mutedDomains: ["spam.example"],
      mutedSubreddits: ["CryptoMoonShots"]
    });
    repository.saveFeedbackEvent({
      id: "feedback_1",
      profileId: "profile_1",
      candidateFullname: "t3_candidate",
      action: "less_like_this",
      reason: "too promotional",
      createdAt: new Date("2026-06-07T12:00:00.000Z")
    });
    repository.close();

    const reopened = createSqliteRepository({ databaseUrl });
    expect(reopened.getUserPreference("profile_1")).toEqual({
      profileId: "profile_1",
      positiveTopics: ["agents"],
      negativeTopics: ["hype"],
      mutedKeywords: ["airdrop"],
      mutedDomains: ["spam.example"],
      mutedSubreddits: ["CryptoMoonShots"]
    });
    expect(reopened.listFeedbackEvents("profile_1")).toHaveLength(1);
    reopened.close();
  });
});
