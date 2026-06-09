import type { RedditClient, RedditPost } from "./reddit-client.js";

export type RedditPostFixture = RedditPost;

export interface FakeRedditClientOptions {
  listings: Record<string, RedditPostFixture[]>;
  failures?: Record<string, Error>;
}

export const redditPostFixtures = {
  visibleLocalLlama: {
    id: "abc123",
    name: "t3_abc123",
    subreddit: "LocalLLaMA",
    title: "Practical notes on running a small local agent",
    selftext: "A concise report on local inference tradeoffs.",
    url: "https://example.com/local-agent-notes",
    permalink:
      "https://www.reddit.com/r/LocalLLaMA/comments/abc123/practical_notes/",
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
  },
  deletedPost: {
    id: "deleted1",
    name: "t3_deleted1",
    subreddit: "OpenAI",
    title: "[deleted]",
    selftext: "[deleted]",
    url: null,
    permalink: "https://www.reddit.com/r/OpenAI/comments/deleted1/deleted/",
    domain: null,
    created_utc: 1780836100,
    score: null,
    num_comments: null,
    link_flair_text: null,
    over_18: false,
    spoiler: false,
    stickied: false,
    locked: false,
    removed_by_category: null,
    author: null
  },
  removedPost: {
    id: "removed1",
    name: "t3_removed1",
    subreddit: "MachineLearning",
    title: "[removed]",
    selftext: "[removed]",
    url: null,
    permalink:
      "https://www.reddit.com/r/MachineLearning/comments/removed1/removed/",
    domain: null,
    created_utc: 1780836200,
    score: 0,
    num_comments: 0,
    link_flair_text: null,
    over_18: false,
    spoiler: false,
    stickied: false,
    locked: false,
    removed_by_category: "moderator",
    author: "moderated_author"
  },
  affiliateReferral: {
    id: "referral1",
    name: "t3_referral1",
    subreddit: "OpenAI",
    title: "Amazing AI tool deal, use my referral code",
    selftext: "Sign up with my affiliate link for a discount.",
    url: "https://spam.example/?ref=affiliate",
    permalink: "https://www.reddit.com/r/OpenAI/comments/referral1/referral/",
    domain: "spam.example",
    created_utc: 1780836300,
    score: 3,
    num_comments: 1,
    link_flair_text: "Promo",
    over_18: false,
    spoiler: false,
    stickied: false,
    locked: false,
    removed_by_category: null,
    author: "promo_author"
  },
  lowQualityPromotion: {
    id: "promo1",
    name: "t3_promo1",
    subreddit: "OpenAI",
    title: "I built an AI wrapper, please upvote",
    selftext: "No details, just launching my product.",
    url: "https://product.example",
    permalink: "https://www.reddit.com/r/OpenAI/comments/promo1/promo/",
    domain: "product.example",
    created_utc: 1780836400,
    score: 1,
    num_comments: 0,
    link_flair_text: "Self Promotion",
    over_18: false,
    spoiler: false,
    stickied: false,
    locked: false,
    removed_by_category: null,
    author: "launch_author"
  }
} satisfies Record<string, RedditPostFixture>;

export function createFakeRedditClient(
  options: FakeRedditClientOptions
): RedditClient {
  return {
    async fetchSubredditPosts(subreddit) {
      const failure = options.failures?.[subreddit];

      if (failure !== undefined) {
        throw failure;
      }

      return options.listings[subreddit] ?? [];
    }
  };
}
