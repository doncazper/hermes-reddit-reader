import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, test } from "vitest";

import { createSqliteRepository } from "../../../src/db/sqlite-repository.js";
import { recordFeedback } from "../../../src/feedback/feedback-service.js";
import { createWatchProfile } from "../../../src/profiles/watch-profile-service.js";

const tempDirs: string[] = [];

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

function repository() {
  const dir = mkdtempSync(join(tmpdir(), "hermes-feedback-service-"));
  tempDirs.push(dir);
  return createSqliteRepository({ databaseUrl: `file:${join(dir, "test.db")}` });
}

describe("MOD-012 feedback service", () => {
  test("REQ-027 persists supported feedback actions", () => {
    const repo = repository();
    createProfile(repo);

    const event = recordFeedback(repo, {
      input: {
        profile_id: "profile_1",
        candidate_fullname: "t3_candidate",
        action: "less_like_this",
        reason: "not relevant"
      },
      idGenerator: () => "feedback_1",
      now: () => new Date("2026-06-07T12:00:00.000Z")
    });

    expect(event).toMatchObject({
      id: "feedback_1",
      profileId: "profile_1",
      candidateFullname: "t3_candidate",
      action: "less_like_this",
      reason: "not relevant"
    });
    expect(repo.listFeedbackEvents("profile_1")).toHaveLength(1);
    repo.close();
  });

  test("REQ-028 mute_domain feedback updates future filtering preferences", () => {
    const repo = repository();
    createProfile(repo);

    recordFeedback(repo, {
      input: {
        profile_id: "profile_1",
        candidate_fullname: "t3_candidate",
        action: "mute_domain",
        domain: "Spam.Example"
      },
      idGenerator: () => "feedback_1",
      now: () => new Date("2026-06-07T12:00:00.000Z")
    });

    expect(repo.getUserPreference("profile_1")?.mutedDomains).toEqual([
      "spam.example"
    ]);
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
    now: () => new Date("2026-06-07T11:00:00.000Z")
  });
}
