import { randomUUID } from "node:crypto";

import type {
  FeedbackEventRecord,
  SqliteRepository
} from "../db/sqlite-repository.js";
import { ValidationError } from "../errors/errors.js";
import type { UserPreference } from "../profiles/profile-schemas.js";

export interface RecordFeedbackOptions {
  input: unknown;
  idGenerator?: () => string;
  now?: () => Date;
}

interface FeedbackInput {
  profile_id: string;
  candidate_fullname: string;
  action: FeedbackEventRecord["action"];
  reason?: string;
  domain?: string;
  subreddit?: string;
}

const supportedActions = new Set<FeedbackEventRecord["action"]>([
  "more_like_this",
  "less_like_this",
  "mark_spam",
  "mute_subreddit",
  "mute_domain"
]);

export function recordFeedback(
  repository: SqliteRepository,
  options: RecordFeedbackOptions
): FeedbackEventRecord {
  const input = parseFeedbackInput(options.input);
  const event: FeedbackEventRecord = {
    id: options.idGenerator?.() ?? randomUUID(),
    profileId: input.profile_id,
    candidateFullname: input.candidate_fullname,
    action: input.action,
    reason: input.reason ?? null,
    createdAt: options.now?.() ?? new Date()
  };

  repository.saveFeedbackEvent(event);
  applyFeedbackPreference(repository, input);

  return event;
}

function parseFeedbackInput(input: unknown): FeedbackInput {
  if (!isRecord(input)) {
    throw new ValidationError("feedback");
  }

  const action = input.action;

  if (
    typeof input.profile_id !== "string" ||
    typeof input.candidate_fullname !== "string" ||
    typeof action !== "string" ||
    !supportedActions.has(action as FeedbackEventRecord["action"])
  ) {
    throw new ValidationError("feedback");
  }

  return {
    profile_id: input.profile_id.trim(),
    candidate_fullname: input.candidate_fullname.trim(),
    action: action as FeedbackEventRecord["action"],
    reason: typeof input.reason === "string" ? input.reason.trim() : undefined,
    domain: typeof input.domain === "string" ? input.domain.trim().toLowerCase() : undefined,
    subreddit: typeof input.subreddit === "string" ? input.subreddit.trim() : undefined
  };
}

function applyFeedbackPreference(
  repository: SqliteRepository,
  input: FeedbackInput
): void {
  const existing =
    repository.getUserPreference(input.profile_id) ??
    emptyPreference(input.profile_id);

  if (input.action === "mute_domain" && input.domain !== undefined) {
    repository.saveUserPreference({
      ...existing,
      mutedDomains: unique([...existing.mutedDomains, input.domain])
    });
  }

  if (input.action === "mute_subreddit" && input.subreddit !== undefined) {
    repository.saveUserPreference({
      ...existing,
      mutedSubreddits: unique([...existing.mutedSubreddits, input.subreddit])
    });
  }
}

function emptyPreference(profileId: string): UserPreference {
  return {
    profileId,
    positiveTopics: [],
    negativeTopics: [],
    mutedKeywords: [],
    mutedDomains: [],
    mutedSubreddits: []
  };
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}

function isRecord(input: unknown): input is Record<string, unknown> {
  return typeof input === "object" && input !== null;
}
