export interface RedditPost {
  id: string;
  name: string;
  subreddit: string;
  title: string;
  selftext: string | null;
  url: string | null;
  permalink: string;
  domain: string | null;
  created_utc: number;
  score: number | null;
  num_comments: number | null;
  link_flair_text: string | null;
  over_18: boolean | null;
  spoiler: boolean | null;
  stickied: boolean | null;
  locked: boolean | null;
  removed_by_category: string | null;
  author: string | null;
}

export interface RedditClient {
  fetchSubredditPosts(subreddit: string): Promise<RedditPost[]>;
}

export type RedditEndpointClass = "subreddit_listing";
export type RedditListingType = "new";
export type RedditHttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export interface RedditListingRequest {
  endpointClass: RedditEndpointClass;
  method: RedditHttpMethod;
  listingType: RedditListingType;
  subreddit: string;
  limit?: number;
}

const SUBREDDIT_NAME_PATTERN = /^[A-Za-z0-9_]{2,21}$/;
const DEFAULT_LISTING_LIMIT = 25;
const MAX_LISTING_LIMIT = 100;

export function assertAllowedRedditListingRequest(
  request: RedditListingRequest
): void {
  if (request.endpointClass !== "subreddit_listing") {
    throw new Error("Unsupported Reddit endpoint class");
  }

  if (request.method !== "GET") {
    throw new Error("Unsupported Reddit endpoint method");
  }

  if (request.listingType !== "new") {
    throw new Error("Unsupported Reddit listing type");
  }

  if (!SUBREDDIT_NAME_PATTERN.test(request.subreddit)) {
    throw new Error("Invalid subreddit name");
  }

  if (
    request.limit !== undefined &&
    (!Number.isInteger(request.limit) ||
      request.limit < 1 ||
      request.limit > MAX_LISTING_LIMIT)
  ) {
    throw new Error("Invalid Reddit listing limit");
  }
}

export function buildAllowedSubredditListingPath(
  request: RedditListingRequest
): string {
  assertAllowedRedditListingRequest(request);

  const limit = request.limit ?? DEFAULT_LISTING_LIMIT;
  const encodedSubreddit = encodeURIComponent(request.subreddit);

  return `/r/${encodedSubreddit}/${request.listingType}.json?limit=${limit}`;
}
