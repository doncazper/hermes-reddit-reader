import { describe, expect, test } from "vitest";

import { getRedditLiveSmokeGate } from "./reddit-live-smoke-gate.js";

const requiredEnv = {
  REDDIT_APP_TYPE: "script",
  REDDIT_CLIENT_ID: "real-client-id",
  REDDIT_CLIENT_SECRET: "real-client-secret",
  REDDIT_USER_AGENT: "hermes-reddit-reader/0.1 by test-user",
  REDDIT_ALLOWED_SUBREDDITS: "announcements"
};

describe("Reddit live smoke gate", () => {
  test("skips by default when explicit live opt-in is absent", () => {
    expect(getRedditLiveSmokeGate(requiredEnv)).toEqual({
      shouldRun: false,
      reason: "RUN_REDDIT_LIVE_SMOKE is not set to 1",
      subreddit: "announcements"
    });
  });

  test("skips when opt-in is present but OAuth env vars are absent", () => {
    expect(getRedditLiveSmokeGate({ RUN_REDDIT_LIVE_SMOKE: "1" })).toEqual({
      shouldRun: false,
      reason:
        "Missing required Reddit live smoke env vars: REDDIT_CLIENT_ID, REDDIT_USER_AGENT, REDDIT_ALLOWED_SUBREDDITS, REDDIT_CLIENT_SECRET",
      subreddit: "announcements"
    });
  });

  test("skips fake or example credentials", () => {
    expect(
      getRedditLiveSmokeGate({
        RUN_REDDIT_LIVE_SMOKE: "1",
        REDDIT_APP_TYPE: "script",
        REDDIT_CLIENT_ID: "example-client-id",
        REDDIT_CLIENT_SECRET: "fake-client-secret",
        REDDIT_USER_AGENT: "hermes-reddit-reader/0.1 by test-user",
        REDDIT_ALLOWED_SUBREDDITS: "example_subreddit"
      })
    ).toEqual({
      shouldRun: false,
      reason:
        "Reddit live smoke env vars look like placeholders: REDDIT_CLIENT_ID, REDDIT_ALLOWED_SUBREDDITS, REDDIT_CLIENT_SECRET",
      subreddit: "example_subreddit"
    });
  });

  test("allows live smoke only with opt-in and real-looking OAuth env vars", () => {
    expect(
      getRedditLiveSmokeGate({
        RUN_REDDIT_LIVE_SMOKE: "1",
        ...requiredEnv,
        REDDIT_LIVE_SMOKE_SUBREDDIT: "announcements"
      })
    ).toEqual({
      shouldRun: true,
      reason: "Reddit live smoke opt-in and OAuth env vars are present",
      subreddit: "announcements"
    });
  });

  test("allows installed app smoke config without a client secret", () => {
    expect(
      getRedditLiveSmokeGate({
        RUN_REDDIT_LIVE_SMOKE: "1",
        REDDIT_APP_TYPE: "installed",
        REDDIT_CLIENT_ID: "real-client-id",
        REDDIT_CLIENT_SECRET: "",
        REDDIT_REDIRECT_URI: "http://localhost:8765/reddit/callback",
        REDDIT_USER_AGENT: "hermes-reddit-reader/0.1 by test-user",
        REDDIT_ALLOWED_SUBREDDITS: "announcements"
      })
    ).toEqual({
      shouldRun: true,
      reason: "Reddit live smoke opt-in and OAuth env vars are present",
      subreddit: "announcements"
    });
  });

  test("skips installed app smoke config when redirect URI is absent", () => {
    expect(
      getRedditLiveSmokeGate({
        RUN_REDDIT_LIVE_SMOKE: "1",
        REDDIT_APP_TYPE: "installed",
        REDDIT_CLIENT_ID: "real-client-id",
        REDDIT_USER_AGENT: "hermes-reddit-reader/0.1 by test-user",
        REDDIT_ALLOWED_SUBREDDITS: "announcements"
      })
    ).toEqual({
      shouldRun: false,
      reason: "Missing required Reddit live smoke env vars: REDDIT_REDIRECT_URI",
      subreddit: "announcements"
    });
  });

  test("skips when the requested smoke subreddit is outside REDDIT_ALLOWED_SUBREDDITS", () => {
    expect(
      getRedditLiveSmokeGate({
        RUN_REDDIT_LIVE_SMOKE: "1",
        ...requiredEnv,
        REDDIT_LIVE_SMOKE_SUBREDDIT: "LocalLLaMA"
      })
    ).toEqual({
      shouldRun: false,
      reason:
        "REDDIT_LIVE_SMOKE_SUBREDDIT must be included in REDDIT_ALLOWED_SUBREDDITS",
      subreddit: "LocalLLaMA"
    });
  });
});
