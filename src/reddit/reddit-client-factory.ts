import type { AppConfig } from "../config/config.js";

import {
  createLocalImportRedditClient,
  type LocalImportRedditClientOptions
} from "./local-import-reddit-client.js";
import type { RedditClient } from "./reddit-client.js";
import { createReadOnlyRedditClient } from "./read-only-reddit-client.js";

export interface RedditClientFactoryOptions {
  fetchImpl?: typeof fetch;
  localImportListings?: LocalImportRedditClientOptions["listings"];
}

export function createDisabledRedditClient(): RedditClient {
  return {
    async fetchSubredditPosts() {
      throw new Error(
        "Reddit access is disabled. Set REDDIT_ACCESS_MODE=oauth for live Reddit API access or REDDIT_ACCESS_MODE=local_import for caller-provided data."
      );
    }
  };
}

export function createRedditClientFromConfig(
  config: AppConfig,
  options: RedditClientFactoryOptions = {}
): RedditClient {
  if (config.redditAccessMode === "oauth") {
    if (config.redditOAuth === null) {
      throw new Error("Reddit OAuth configuration is required for oauth mode");
    }

    return createReadOnlyRedditClient(
      {
        appType: config.redditOAuth.appType,
        clientId: config.redditOAuth.clientId,
        clientSecret: config.redditOAuth.clientSecret,
        redirectUri: config.redditOAuth.redirectUri,
        userAgent: config.redditOAuth.userAgent,
        allowedSubreddits: config.redditOAuth.allowedSubreddits
      },
      options.fetchImpl
    );
  }

  if (config.redditAccessMode === "local_import") {
    return createLocalImportRedditClient({
      listings: options.localImportListings ?? {}
    });
  }

  return createDisabledRedditClient();
}
