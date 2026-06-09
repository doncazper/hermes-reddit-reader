import type { RedditCandidateRecord } from "../db/sqlite-repository.js";
import type { RedditPostFixture } from "../reddit/fake-reddit-client.js";

export interface CandidateContentCacheRecord {
  id: string;
  candidateFullname: string;
  titleSnapshot: string | null;
  selftextPreview: string | null;
  rawExcerpt: string | null;
  contentHash: string | null;
  fetchedAt: Date;
  expiresAt: Date;
}

export interface NormalizeRedditPostOptions {
  post: RedditPostFixture;
  fetchedAt: Date;
  contentCacheTtlHours: number;
}

export interface NormalizedRedditPost {
  candidate: RedditCandidateRecord;
  contentCache: CandidateContentCacheRecord;
}

export function normalizeRedditPost(
  options: NormalizeRedditPostOptions
): NormalizedRedditPost {
  const deletionState = getDeletionState(options.post);
  const selftextPreview = options.post.selftext?.trim() || null;
  const title = options.post.title.trim();

  return {
    candidate: {
      fullname: options.post.name,
      subreddit: options.post.subreddit,
      title,
      url: options.post.url,
      canonicalUrl: canonicalizeUrl(options.post.url),
      domain: options.post.domain?.toLowerCase() ?? null,
      permalink: options.post.permalink,
      createdUtc: new Date(options.post.created_utc * 1000),
      score: options.post.score,
      numComments: options.post.num_comments,
      flair: options.post.link_flair_text,
      over18: options.post.over_18,
      spoiler: options.post.spoiler,
      stickied: options.post.stickied,
      locked: options.post.locked,
      deletionState,
      firstSeenAt: options.fetchedAt,
      lastSeenAt: options.fetchedAt
    },
    contentCache: {
      id: `cache_${options.post.name}`,
      candidateFullname: options.post.name,
      titleSnapshot: title,
      selftextPreview,
      rawExcerpt: selftextPreview,
      contentHash:
        selftextPreview === null ? title : `${title}:${selftextPreview}`,
      fetchedAt: options.fetchedAt,
      expiresAt: addHours(options.fetchedAt, options.contentCacheTtlHours)
    }
  };
}

function getDeletionState(
  post: RedditPostFixture
): RedditCandidateRecord["deletionState"] {
  if (post.title === "[deleted]" || post.selftext === "[deleted]") {
    return "deleted";
  }

  if (
    post.title === "[removed]" ||
    post.selftext === "[removed]" ||
    post.removed_by_category !== null
  ) {
    return "removed";
  }

  return "visible";
}

function canonicalizeUrl(url: string | null): string | null {
  if (url === null) {
    return null;
  }

  const parsed = new URL(url);
  parsed.hash = "";
  parsed.searchParams.sort();
  return parsed.toString();
}

function addHours(date: Date, hours: number): Date {
  return new Date(date.getTime() + hours * 60 * 60 * 1000);
}
