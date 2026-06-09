import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, test } from "vitest";

import { createSqliteRepository } from "../../../src/db/sqlite-repository.js";
import {
  createWatchProfile,
  updateWatchProfile
} from "../../../src/profiles/watch-profile-service.js";

const tempDirs: string[] = [];

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

function repository() {
  const dir = mkdtempSync(join(tmpdir(), "hermes-profile-service-"));
  tempDirs.push(dir);
  return createSqliteRepository({ databaseUrl: `file:${join(dir, "test.db")}` });
}

describe("MOD-002 watch profile manager", () => {
  test("REQ-001 REQ-003 REQ-004 REQ-005 REQ-047 REQ-048 creates one active profile with preferences", () => {
    const repo = repository();

    const created = createWatchProfile(repo, {
      input: {
        user_id: "user_1",
        name: "AI Radar",
        core_subreddits: ["LocalLLaMA", "OpenAI"],
        positive_topics: ["agents"],
        negative_topics: ["hype"],
        muted_keywords: ["airdrop"],
        muted_domains: ["spam.example"],
        muted_subreddits: ["CryptoMoonShots"],
        timezone: "America/Los_Angeles",
        digest_size: 20
      },
      idGenerator: () => "profile_1",
      now: () => new Date("2026-06-07T12:00:00.000Z")
    });

    expect(created).toEqual({
      profileId: "profile_1",
      status: "active",
      coreSubreddits: ["LocalLLaMA", "OpenAI"],
      cadence: "daily"
    });
    expect(repo.getWatchProfile("profile_1")).toMatchObject({
      id: "profile_1",
      userId: "user_1",
      name: "AI Radar",
      digestSize: 20,
      timezone: "America/Los_Angeles",
      isActive: true
    });
    expect(repo.listProfileSubreddits("profile_1")).toEqual([
      "LocalLLaMA",
      "OpenAI"
    ]);
    expect(repo.getUserPreference("profile_1")).toMatchObject({
      positiveTopics: ["agents"],
      negativeTopics: ["hype"],
      mutedDomains: ["spam.example"]
    });

    repo.close();
  });

  test("REQ-002 rejects a second active MVP profile for the same user", () => {
    const repo = repository();
    const now = () => new Date("2026-06-07T12:00:00.000Z");

    createWatchProfile(repo, {
      input: {
        user_id: "user_1",
        name: "AI Radar",
        core_subreddits: ["OpenAI"],
        timezone: "America/Los_Angeles",
        digest_size: 20
      },
      idGenerator: () => "profile_1",
      now
    });

    expect(() =>
      createWatchProfile(repo, {
        input: {
          user_id: "user_1",
          name: "Second Radar",
          core_subreddits: ["LocalLLaMA"],
          timezone: "America/Los_Angeles",
          digest_size: 10
        },
        idGenerator: () => "profile_2",
        now
      })
    ).toThrow(/PROFILE_EXISTS/);

    repo.close();
  });

  test("updates mutable profile fields and preferences without creating another profile", () => {
    const repo = repository();
    const now = () => new Date("2026-06-07T12:00:00.000Z");

    createWatchProfile(repo, {
      input: {
        user_id: "user_1",
        name: "AI Radar",
        core_subreddits: ["OpenAI"],
        timezone: "America/Los_Angeles",
        digest_size: 20
      },
      idGenerator: () => "profile_1",
      now
    });

    updateWatchProfile(repo, {
      profileId: "profile_1",
      input: {
        name: "Updated Radar",
        core_subreddits: ["MachineLearning", "OpenAI"],
        positive_topics: ["papers"],
        muted_domains: ["lowvalue.example"],
        digest_size: 15
      },
      now: () => new Date("2026-06-07T13:00:00.000Z")
    });

    expect(repo.getWatchProfile("profile_1")).toMatchObject({
      name: "Updated Radar",
      digestSize: 15
    });
    expect(repo.listProfileSubreddits("profile_1")).toEqual([
      "MachineLearning",
      "OpenAI"
    ]);
    expect(repo.getUserPreference("profile_1")).toMatchObject({
      positiveTopics: ["papers"],
      mutedDomains: ["lowvalue.example"]
    });

    repo.close();
  });
});
