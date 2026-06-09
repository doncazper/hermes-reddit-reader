import { randomUUID } from "node:crypto";

import { normalizeRedditPost } from "../candidates/candidate-normalizer.js";
import type { SqliteRepository } from "../db/sqlite-repository.js";
import type { RedditClient } from "../reddit/reddit-client.js";

export interface ScanCoreSubredditsOptions {
  repository: SqliteRepository;
  redditClient: RedditClient;
  profileId: string;
  fetchedAt: Date;
  contentCacheTtlHours: number;
}

export interface ScanCoreSubredditsResult {
  profileId: string;
  status: "completed" | "partial" | "failed";
  fetchedCount: number;
  errorCount: number;
}

interface RedditFetchError {
  code: string;
  statusCode: number | null;
  rateLimit: {
    used: number | null;
    remaining: number | null;
    resetSeconds: number | null;
  };
  message: string;
}

function isRedditFetchError(error: unknown): error is RedditFetchError {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    "statusCode" in error &&
    "rateLimit" in error &&
    "message" in error
  );
}

export async function scanCoreSubreddits(
  options: ScanCoreSubredditsOptions
): Promise<ScanCoreSubredditsResult> {
  const subreddits = options.repository.listProfileSubreddits(
    options.profileId
  );
  let fetchedCount = 0;
  let errorCount = 0;

  for (const subreddit of subreddits) {
    const startedAt = options.fetchedAt;

    try {
      const posts = await options.redditClient.fetchSubredditPosts(subreddit);

      for (const post of posts) {
        const normalized = normalizeRedditPost({
          post,
          fetchedAt: options.fetchedAt,
          contentCacheTtlHours: options.contentCacheTtlHours
        });
        options.repository.saveCandidate(normalized.candidate);
        options.repository.saveContentCache(normalized.contentCache);
        fetchedCount += 1;
      }

      options.repository.saveFetchAudit({
        id: randomUUID(),
        profileId: options.profileId,
        endpointClass: "subreddit_listing",
        subreddit,
        statusCode: 200,
        rateLimitUsed: null,
        rateLimitRemaining: null,
        rateLimitResetSeconds: null,
        errorCode: null,
        errorMessage: null,
        startedAt,
        completedAt: options.fetchedAt
      });
    } catch (error) {
      const redditError = isRedditFetchError(error) ? error : null;
      errorCount += 1;
      options.repository.saveFetchAudit({
        id: randomUUID(),
        profileId: options.profileId,
        endpointClass: "subreddit_listing",
        subreddit,
        statusCode: redditError?.statusCode ?? null,
        rateLimitUsed: redditError?.rateLimit.used ?? null,
        rateLimitRemaining: redditError?.rateLimit.remaining ?? null,
        rateLimitResetSeconds: redditError?.rateLimit.resetSeconds ?? null,
        errorCode: redditError?.code ?? "UPSTREAM_ERROR",
        errorMessage:
          error instanceof Error ? error.message : "Unknown Reddit fetch error",
        startedAt,
        completedAt: options.fetchedAt
      });
    }
  }

  return {
    profileId: options.profileId,
    status:
      errorCount === 0
        ? "completed"
        : fetchedCount === 0
          ? "failed"
          : "partial",
    fetchedCount,
    errorCount
  };
}
