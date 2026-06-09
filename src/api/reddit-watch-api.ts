import type { SqliteRepository } from "../db/sqlite-repository.js";
import { AccessDeniedError, ProfileNotFoundError } from "../errors/errors.js";
import { recordFeedback } from "../feedback/feedback-service.js";

export interface RedditWatchGetDigestInput {
  user_id: string;
  profile_id: string;
}

export interface RedditWatchDigestItem {
  rank: number;
  title: string;
  subreddit: string;
  summary: string | null;
  reasons: string[];
  permalink: string;
}

export interface RedditWatchGetDigestResult {
  profileId: string;
  digestId: string | null;
  status: string;
  text: string;
  items: RedditWatchDigestItem[];
}

export function redditWatchGetDigest(
  repository: SqliteRepository,
  input: RedditWatchGetDigestInput
): RedditWatchGetDigestResult {
  const profile = repository.getWatchProfile(input.profile_id);

  if (profile === null) {
    throw new ProfileNotFoundError(input.profile_id);
  }

  if (profile.userId !== input.user_id) {
    throw new AccessDeniedError();
  }

  const run = repository.getLatestDigestRun(input.profile_id);

  if (run === null) {
    return {
      profileId: input.profile_id,
      digestId: null,
      status: "empty",
      text: "",
      items: []
    };
  }

  const items = repository.listDigestItems(run.id).map((item) => ({
    rank: item.rank,
    title: item.title,
    subreddit: item.subreddit,
    summary: item.summary,
    reasons: [...item.whyRelevant, ...item.whyQuality],
    permalink: item.permalink
  }));

  return {
    profileId: input.profile_id,
    digestId: run.id,
    status: run.status,
    text: renderPlainTextDigest(items),
    items
  };
}

export function redditWatchFeedback(
  repository: SqliteRepository,
  input: unknown
) {
  return recordFeedback(repository, { input });
}

function renderPlainTextDigest(items: RedditWatchDigestItem[]): string {
  return items
    .map(
      (item) =>
        `${item.rank}. ${item.title}\nSubreddit: r/${item.subreddit}\nSummary: ${item.summary ?? ""}\nReasons: ${item.reasons.join("; ")}\nPermalink: ${item.permalink}`
    )
    .join("\n\n");
}
