import { describe, expect, test } from "vitest";

import {
  parseCreateProfileInput,
  parseUpdateProfileInput
} from "../../../src/profiles/profile-schemas.js";

describe("REQ-001 REQ-003 REQ-004 REQ-005 profile input validation", () => {
  test("normalizes a valid create profile payload for profile management", () => {
    const input = parseCreateProfileInput({
      user_id: "user_123",
      name: " AI Radar ",
      core_subreddits: [" LocalLLaMA ", "OpenAI"],
      positive_topics: [" agents ", "local inference"],
      negative_topics: [" hype "],
      muted_keywords: ["coin shill"],
      muted_domains: [" Example.COM "],
      muted_subreddits: [" CryptoMoonShots "],
      timezone: "America/Los_Angeles",
      digest_size: 20
    });

    expect(input).toEqual({
      userId: "user_123",
      name: "AI Radar",
      coreSubreddits: ["LocalLLaMA", "OpenAI"],
      positiveTopics: ["agents", "local inference"],
      negativeTopics: ["hype"],
      mutedKeywords: ["coin shill"],
      mutedDomains: ["example.com"],
      mutedSubreddits: ["CryptoMoonShots"],
      timezone: "America/Los_Angeles",
      digestSize: 20,
      cadence: "daily"
    });
  });

  test("REQ-003 rejects an empty core subreddit list", () => {
    expect(() =>
      parseCreateProfileInput({
        user_id: "user_123",
        name: "AI Radar",
        core_subreddits: [],
        timezone: "America/Los_Angeles",
        digest_size: 20
      })
    ).toThrow(/VALIDATION_ERROR/);
  });

  test("REQ-040 rejects invalid subreddit, timezone, domain, and digest size inputs", () => {
    expect(() =>
      parseCreateProfileInput({
        user_id: "user_123",
        name: "AI Radar",
        core_subreddits: ["bad/subreddit"],
        muted_domains: ["not a domain"],
        timezone: "Mars/Base",
        digest_size: 0
      })
    ).toThrow(/VALIDATION_ERROR/);
  });

  test("validates update profile payloads without requiring unchanged fields", () => {
    const input = parseUpdateProfileInput({
      positive_topics: [" TypeScript "],
      muted_domains: ["Spam.Example"]
    });

    expect(input).toEqual({
      positiveTopics: ["TypeScript"],
      mutedDomains: ["spam.example"]
    });
  });
});
