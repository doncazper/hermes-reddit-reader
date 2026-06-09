import {
  assertAllowedRedditListingRequest,
  type RedditClient,
  type RedditPost
} from "./reddit-client.js";

export interface LocalImportRedditClientOptions {
  listings: Record<string, RedditPost[]>;
}

export function createLocalImportRedditClient(
  options: LocalImportRedditClientOptions
): RedditClient {
  return {
    async fetchSubredditPosts(subreddit) {
      assertAllowedRedditListingRequest({
        endpointClass: "subreddit_listing",
        method: "GET",
        listingType: "new",
        subreddit
      });

      return [...(options.listings[subreddit] ?? [])];
    }
  };
}
