import { describe, expect, test } from "vitest";

import { createLocalImportRedditClient } from "../../../src/reddit/local-import-reddit-client.js";
import { redditPostFixtures } from "../../../src/reddit/fake-reddit-client.js";

describe("No-key Reddit fallback client", () => {
  test("REQ-035 reads only caller-provided local import data without scraping Reddit", async () => {
    const client = createLocalImportRedditClient({
      listings: {
        LocalLLaMA: [redditPostFixtures.visibleLocalLlama]
      }
    });

    await expect(client.fetchSubredditPosts("LocalLLaMA")).resolves.toEqual([
      redditPostFixtures.visibleLocalLlama
    ]);
    await expect(client.fetchSubredditPosts("OpenAI")).resolves.toEqual([]);
  });
});
