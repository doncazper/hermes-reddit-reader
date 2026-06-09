import { Buffer } from "node:buffer";

import { describe, expect, test } from "vitest";

import {
  assertAllowedRedditListingRequest,
  buildAllowedSubredditListingPath
} from "../../../src/reddit/reddit-client.js";
import {
  createReadOnlyRedditClient,
  RedditApiError
} from "../../../src/reddit/read-only-reddit-client.js";

describe("IR-STEP-014 read-only Reddit API client", () => {
  test("REQ-007 REQ-034 rejects unsupported endpoint methods before network execution", () => {
    expect(() =>
      assertAllowedRedditListingRequest({
        endpointClass: "subreddit_listing",
        method: "POST",
        listingType: "new",
        subreddit: "LocalLLaMA"
      })
    ).toThrow(/method/);
  });

  test("REQ-007 allows only MVP subreddit listing paths", () => {
    expect(
      buildAllowedSubredditListingPath({
        endpointClass: "subreddit_listing",
        method: "GET",
        listingType: "new",
        subreddit: "LocalLLaMA",
        limit: 10
      })
    ).toBe("/r/LocalLLaMA/new.json?limit=10");
  });

  test("REQ-006 REQ-038 REQ-039 fetches subreddit posts through OAuth and read-only listing endpoint", async () => {
    const requests: Array<{ url: string; init: RequestInit | undefined }> = [];
    const fetchImpl: typeof fetch = async (input, init) => {
      const url = String(input);
      requests.push({ url, init });

      if (url === "https://www.reddit.com/api/v1/access_token") {
        return new Response(
          JSON.stringify({
            access_token: "test-access-token",
            token_type: "bearer",
            expires_in: 3600
          }),
          { status: 200 }
        );
      }

      return new Response(
        JSON.stringify({
          data: {
            children: [
              {
                data: {
                  id: "abc123",
                  name: "t3_abc123",
                  subreddit: "LocalLLaMA",
                  title: "Practical notes on running a small local agent",
                  selftext: "A concise report.",
                  url: "https://example.com/local-agent-notes",
                  permalink: "/r/LocalLLaMA/comments/abc123/practical_notes/",
                  domain: "example.com",
                  created_utc: 1780812000,
                  score: 128,
                  num_comments: 34,
                  link_flair_text: "Discussion",
                  over_18: false,
                  spoiler: false,
                  stickied: false,
                  locked: false,
                  removed_by_category: null,
                  author: "example_author"
                }
              }
            ]
          }
        }),
        {
          status: 200,
          headers: {
            "x-ratelimit-used": "1",
            "x-ratelimit-remaining": "99",
            "x-ratelimit-reset": "60"
          }
        }
      );
    };

    const client = createReadOnlyRedditClient(
      {
        appType: "script",
        clientId: "client-id",
        clientSecret: "client-secret",
        userAgent: "hermes-reddit-reader/0.1",
        allowedSubreddits: ["LocalLLaMA"],
        listingLimit: 10
      },
      fetchImpl
    );

    await expect(client.fetchSubredditPosts("LocalLLaMA")).resolves.toEqual([
      expect.objectContaining({
        id: "abc123",
        name: "t3_abc123",
        subreddit: "LocalLLaMA",
        permalink:
          "https://www.reddit.com/r/LocalLLaMA/comments/abc123/practical_notes/"
      })
    ]);
    expect(requests.map((request) => request.url)).toEqual([
      "https://www.reddit.com/api/v1/access_token",
      "https://oauth.reddit.com/r/LocalLLaMA/new.json?limit=10"
    ]);
    expect(requests[0]?.init?.headers).toMatchObject({
      Authorization: `Basic ${Buffer.from("client-id:client-secret").toString(
        "base64"
      )}`,
      "User-Agent": "hermes-reddit-reader/0.1"
    });
    expect(requests[0]?.init?.body).toBe(
      "grant_type=client_credentials&scope=read"
    );
    expect(requests[1]?.init?.method).toBe("GET");
    expect(client.getLastRateLimit()).toEqual({
      used: 1,
      remaining: 99,
      resetSeconds: 60
    });
  });

  test("REQ-029 exposes rate-limit metadata without raw response bodies", async () => {
    const fetchImpl: typeof fetch = async (input) => {
      const url = String(input);

      if (url === "https://www.reddit.com/api/v1/access_token") {
        return new Response(
          JSON.stringify({
            access_token: "test-access-token",
            token_type: "bearer",
            expires_in: 3600
          }),
          { status: 200 }
        );
      }

      return new Response(JSON.stringify({ error: "rate limited" }), {
        status: 429,
        headers: {
          "x-ratelimit-used": "100",
          "x-ratelimit-remaining": "0",
          "x-ratelimit-reset": "300"
        }
      });
    };
    const client = createReadOnlyRedditClient(
      {
        appType: "script",
        clientId: "client-id",
        clientSecret: "client-secret",
        userAgent: "hermes-reddit-reader/0.1",
        allowedSubreddits: ["OpenAI"]
      },
      fetchImpl
    );

    await expect(client.fetchSubredditPosts("OpenAI")).rejects.toMatchObject({
      code: "REDDIT_RATE_LIMITED",
      statusCode: 429,
      rateLimit: {
        used: 100,
        remaining: 0,
        resetSeconds: 300
      }
    } satisfies Partial<RedditApiError>);
  });

  test("REQ-007 rejects non-allowlisted subreddit reads before OAuth or network access", async () => {
    let networkCalls = 0;
    const client = createReadOnlyRedditClient(
      {
        appType: "script",
        clientId: "client-id",
        clientSecret: "client-secret",
        userAgent: "hermes-reddit-reader/0.1",
        allowedSubreddits: ["LocalLLaMA"]
      },
      async () => {
        networkCalls += 1;
        return new Response(null, { status: 500 });
      }
    );

    await expect(client.fetchSubredditPosts("OpenAI")).rejects.toThrow(
      /not allowlisted/
    );
    expect(networkCalls).toBe(0);
  });

  test("REQ-038 supports installed app OAuth without sending a client secret", async () => {
    const requests: Array<{ url: string; init: RequestInit | undefined }> = [];
    const fetchImpl: typeof fetch = async (input, init) => {
      const url = String(input);
      requests.push({ url, init });

      if (url === "https://www.reddit.com/api/v1/access_token") {
        return new Response(
          JSON.stringify({
            access_token: "installed-access-token",
            token_type: "bearer",
            expires_in: 3600
          }),
          { status: 200 }
        );
      }

      return new Response(JSON.stringify({ data: { children: [] } }), {
        status: 200
      });
    };
    const client = createReadOnlyRedditClient(
      {
        appType: "installed",
        clientId: "installed-client-id",
        clientSecret: null,
        redirectUri: "http://localhost:8765/reddit/callback",
        userAgent: "hermes-reddit-reader/0.1",
        allowedSubreddits: ["announcements"]
      },
      fetchImpl
    );

    await expect(client.fetchSubredditPosts("announcements")).resolves.toEqual(
      []
    );
    expect(requests[0]?.init?.headers).toMatchObject({
      Authorization: `Basic ${Buffer.from("installed-client-id:").toString(
        "base64"
      )}`,
      "User-Agent": "hermes-reddit-reader/0.1"
    });
    expect(requests[0]?.init?.body).toBe(
      "grant_type=https%3A%2F%2Foauth.reddit.com%2Fgrants%2Finstalled_client&device_id=DO_NOT_TRACK_THIS_DEVICE&scope=read"
    );
    expect(requests[1]?.init?.method).toBe("GET");
  });
});
