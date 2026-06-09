import Database from "better-sqlite3";

import type { CandidateContentCacheRecord } from "../candidates/candidate-normalizer.js";
import type {
  DigestItemRecord,
  DigestRunRecord
} from "../digests/digest-composer.js";
import type { UserPreference, WatchProfile } from "../profiles/profile-schemas.js";

export interface UserRecord {
  id: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface RedditCandidateRecord {
  fullname: string;
  subreddit: string;
  title: string;
  url: string | null;
  canonicalUrl: string | null;
  domain: string | null;
  permalink: string;
  createdUtc: Date;
  score: number | null;
  numComments: number | null;
  flair: string | null;
  over18: boolean | null;
  spoiler: boolean | null;
  stickied: boolean | null;
  locked: boolean | null;
  deletionState: "visible" | "deleted" | "removed" | "unavailable";
  firstSeenAt: Date;
  lastSeenAt: Date;
}

export interface FetchAuditRecord {
  id: string;
  profileId: string | null;
  endpointClass: string;
  subreddit: string | null;
  statusCode: number | null;
  rateLimitUsed: number | null;
  rateLimitRemaining: number | null;
  rateLimitResetSeconds: number | null;
  errorCode: string | null;
  errorMessage: string | null;
  startedAt: Date;
  completedAt: Date | null;
}

export interface FeedbackEventRecord {
  id: string;
  profileId: string;
  candidateFullname: string;
  action:
    | "more_like_this"
    | "less_like_this"
    | "mark_spam"
    | "mute_subreddit"
    | "mute_domain";
  reason: string | null;
  createdAt: Date;
}

export interface SqliteRepository {
  saveUser(user: UserRecord): void;
  saveWatchProfile(profile: WatchProfile): void;
  getWatchProfile(profileId: string): WatchProfile | null;
  findActiveProfileByUserId(userId: string): WatchProfile | null;
  saveProfileSubreddits(profileId: string, subreddits: string[]): void;
  listProfileSubreddits(profileId: string): string[];
  saveUserPreference(preference: UserPreference): void;
  getUserPreference(profileId: string): UserPreference | null;
  saveCandidate(candidate: RedditCandidateRecord): void;
  getCandidate(fullname: string): RedditCandidateRecord | null;
  listCandidates(): RedditCandidateRecord[];
  saveContentCache(cache: CandidateContentCacheRecord): void;
  getContentCache(id: string): CandidateContentCacheRecord | null;
  deleteExpiredContentCache(now: Date): number;
  saveFetchAudit(audit: FetchAuditRecord): void;
  listFetchAudits(): FetchAuditRecord[];
  saveFeedbackEvent(event: FeedbackEventRecord): void;
  listFeedbackEvents(profileId: string): FeedbackEventRecord[];
  saveDigestRun(run: DigestRunRecord): void;
  saveDigestItems(items: DigestItemRecord[]): void;
  getLatestDigestRun(profileId: string): DigestRunRecord | null;
  listDigestItems(digestRunId: string): DigestItemRecord[];
  close(): void;
}

export interface CreateSqliteRepositoryOptions {
  databaseUrl: string;
}

interface CandidateRow {
  fullname: string;
  subreddit: string;
  title: string;
  url: string | null;
  canonical_url: string | null;
  domain: string | null;
  permalink: string;
  created_utc: string;
  score: number | null;
  num_comments: number | null;
  flair: string | null;
  over18: number | null;
  spoiler: number | null;
  stickied: number | null;
  locked: number | null;
  deletion_state: RedditCandidateRecord["deletionState"];
  first_seen_at: string;
  last_seen_at: string;
}

interface UserPreferenceRow {
  profile_id: string;
  positive_topics: string;
  negative_topics: string;
  muted_keywords: string;
  muted_domains: string;
  muted_subreddits: string;
}

interface WatchProfileRow {
  id: string;
  user_id: string;
  name: string;
  cadence: "daily";
  timezone: string;
  digest_size: number;
  is_active: number;
  created_at: string;
  updated_at: string;
}

interface ProfileSubredditRow {
  subreddit: string;
}

interface FetchAuditRow {
  id: string;
  profile_id: string | null;
  endpoint_class: string;
  subreddit: string | null;
  status_code: number | null;
  rate_limit_used: number | null;
  rate_limit_remaining: number | null;
  rate_limit_reset_seconds: number | null;
  error_code: string | null;
  error_message: string | null;
  started_at: string;
  completed_at: string | null;
}

interface ContentCacheRow {
  id: string;
  candidate_fullname: string;
  title_snapshot: string | null;
  selftext_preview: string | null;
  raw_excerpt: string | null;
  content_hash: string | null;
  fetched_at: string;
  expires_at: string;
}

interface FeedbackEventRow {
  id: string;
  profile_id: string;
  candidate_fullname: string;
  action: FeedbackEventRecord["action"];
  reason: string | null;
  created_at: string;
}

interface DigestRunRow {
  id: string;
  profile_id: string;
  window_start: string;
  window_end: string;
  status: DigestRunRecord["status"];
  item_count: number;
  generated_at: string;
  error_summary: string | null;
}

interface DigestItemRow {
  id: string;
  digest_run_id: string;
  candidate_fullname: string;
  rank: number;
  title: string;
  subreddit: string;
  permalink: string;
  summary: string | null;
  why_relevant: string;
  why_quality: string;
  source_pool: "core";
  created_at: string;
}

export function createSqliteRepository(
  options: CreateSqliteRepositoryOptions
): SqliteRepository {
  const database = new Database(resolveDatabasePath(options.databaseUrl));
  database.pragma("foreign_keys = ON");
  migrate(database);

  return {
    saveUser(user) {
      database
        .prepare(
          `insert into users (id, created_at, updated_at)
           values (@id, @createdAt, @updatedAt)
           on conflict(id) do update set updated_at = excluded.updated_at`
        )
        .run({
          id: user.id,
          createdAt: toIso(user.createdAt),
          updatedAt: toIso(user.updatedAt)
        });
    },

    saveWatchProfile(profile) {
      database
        .prepare(
          `insert into watch_profiles
           (id, user_id, name, cadence, timezone, digest_size, is_active, created_at, updated_at)
           values
           (@id, @userId, @name, @cadence, @timezone, @digestSize, @isActive, @createdAt, @updatedAt)
           on conflict(id) do update set
             name = excluded.name,
             timezone = excluded.timezone,
             digest_size = excluded.digest_size,
             is_active = excluded.is_active,
             updated_at = excluded.updated_at`
        )
        .run({
          id: profile.id,
          userId: profile.userId,
          name: profile.name,
          cadence: profile.cadence,
          timezone: profile.timezone,
          digestSize: profile.digestSize,
          isActive: fromBoolean(profile.isActive),
          createdAt: toIso(profile.createdAt),
          updatedAt: toIso(profile.updatedAt)
        });
    },

    getWatchProfile(profileId) {
      const row = database
        .prepare("select * from watch_profiles where id = ?")
        .get(profileId) as WatchProfileRow | undefined;

      return row === undefined ? null : watchProfileFromRow(row);
    },

    findActiveProfileByUserId(userId) {
      const row = database
        .prepare(
          "select * from watch_profiles where user_id = ? and is_active = 1 limit 1"
        )
        .get(userId) as WatchProfileRow | undefined;

      return row === undefined ? null : watchProfileFromRow(row);
    },

    saveProfileSubreddits(profileId, subreddits) {
      const replaceSubreddits = database.transaction(() => {
        database
          .prepare("delete from watch_profile_subreddits where profile_id = ?")
          .run(profileId);

        const insert = database.prepare(
          `insert into watch_profile_subreddits
           (profile_id, subreddit, tier, status, added_by)
           values (?, ?, 'core', 'active', 'user')`
        );

        for (const subreddit of subreddits) {
          insert.run(profileId, subreddit);
        }
      });

      replaceSubreddits();
    },

    listProfileSubreddits(profileId) {
      return database
        .prepare(
          "select subreddit from watch_profile_subreddits where profile_id = ? order by position asc, subreddit asc"
        )
        .all(profileId)
        .map((row) => (row as ProfileSubredditRow).subreddit);
    },

    saveUserPreference(preference) {
      database
        .prepare(
          `insert into user_preferences
           (profile_id, positive_topics, negative_topics, muted_keywords, muted_domains, muted_subreddits)
           values
           (@profileId, @positiveTopics, @negativeTopics, @mutedKeywords, @mutedDomains, @mutedSubreddits)
           on conflict(profile_id) do update set
             positive_topics = excluded.positive_topics,
             negative_topics = excluded.negative_topics,
             muted_keywords = excluded.muted_keywords,
             muted_domains = excluded.muted_domains,
             muted_subreddits = excluded.muted_subreddits`
        )
        .run({
          profileId: preference.profileId,
          positiveTopics: stringifyList(preference.positiveTopics),
          negativeTopics: stringifyList(preference.negativeTopics),
          mutedKeywords: stringifyList(preference.mutedKeywords),
          mutedDomains: stringifyList(preference.mutedDomains),
          mutedSubreddits: stringifyList(preference.mutedSubreddits)
        });
    },

    getUserPreference(profileId) {
      const row = database
        .prepare("select * from user_preferences where profile_id = ?")
        .get(profileId) as UserPreferenceRow | undefined;

      return row === undefined
        ? null
        : {
            profileId: row.profile_id,
            positiveTopics: parseList(row.positive_topics),
            negativeTopics: parseList(row.negative_topics),
            mutedKeywords: parseList(row.muted_keywords),
            mutedDomains: parseList(row.muted_domains),
            mutedSubreddits: parseList(row.muted_subreddits)
          };
    },

    saveCandidate(candidate) {
      database
        .prepare(
          `insert into reddit_candidates
           (fullname, subreddit, title, url, canonical_url, domain, permalink, created_utc,
            score, num_comments, flair, over18, spoiler, stickied, locked, deletion_state,
            first_seen_at, last_seen_at)
           values
           (@fullname, @subreddit, @title, @url, @canonicalUrl, @domain, @permalink, @createdUtc,
            @score, @numComments, @flair, @over18, @spoiler, @stickied, @locked, @deletionState,
            @firstSeenAt, @lastSeenAt)
           on conflict(fullname) do update set
             title = excluded.title,
             score = excluded.score,
             num_comments = excluded.num_comments,
             deletion_state = excluded.deletion_state,
             last_seen_at = excluded.last_seen_at`
        )
        .run({
          ...candidate,
          createdUtc: toIso(candidate.createdUtc),
          over18: fromNullableBoolean(candidate.over18),
          spoiler: fromNullableBoolean(candidate.spoiler),
          stickied: fromNullableBoolean(candidate.stickied),
          locked: fromNullableBoolean(candidate.locked),
          firstSeenAt: toIso(candidate.firstSeenAt),
          lastSeenAt: toIso(candidate.lastSeenAt)
        });
    },

    getCandidate(fullname) {
      const row = database
        .prepare("select * from reddit_candidates where fullname = ?")
        .get(fullname) as CandidateRow | undefined;

      return row === undefined ? null : candidateFromRow(row);
    },

    listCandidates() {
      return database
        .prepare("select * from reddit_candidates order by first_seen_at asc, fullname asc")
        .all()
        .map((row) => candidateFromRow(row as CandidateRow));
    },

    saveContentCache(cache) {
      database
        .prepare(
          `insert into candidate_content_cache
           (id, candidate_fullname, title_snapshot, selftext_preview, raw_excerpt,
            content_hash, fetched_at, expires_at)
           values
           (@id, @candidateFullname, @titleSnapshot, @selftextPreview, @rawExcerpt,
            @contentHash, @fetchedAt, @expiresAt)
           on conflict(id) do update set
             title_snapshot = excluded.title_snapshot,
             selftext_preview = excluded.selftext_preview,
             raw_excerpt = excluded.raw_excerpt,
             content_hash = excluded.content_hash,
             fetched_at = excluded.fetched_at,
             expires_at = excluded.expires_at`
        )
        .run({
          ...cache,
          fetchedAt: toIso(cache.fetchedAt),
          expiresAt: toIso(cache.expiresAt)
        });
    },

    getContentCache(id) {
      const row = database
        .prepare("select * from candidate_content_cache where id = ?")
        .get(id) as ContentCacheRow | undefined;

      return row === undefined ? null : contentCacheFromRow(row);
    },

    deleteExpiredContentCache(now) {
      const result = database
        .prepare("delete from candidate_content_cache where expires_at <= ?")
        .run(toIso(now));

      return result.changes;
    },

    saveFetchAudit(audit) {
      database
        .prepare(
          `insert into fetch_audit
           (id, profile_id, endpoint_class, subreddit, status_code, rate_limit_used,
            rate_limit_remaining, rate_limit_reset_seconds, error_code, error_message,
            started_at, completed_at)
           values
           (@id, @profileId, @endpointClass, @subreddit, @statusCode, @rateLimitUsed,
            @rateLimitRemaining, @rateLimitResetSeconds, @errorCode, @errorMessage,
            @startedAt, @completedAt)`
        )
        .run({
          ...audit,
          startedAt: toIso(audit.startedAt),
          completedAt:
            audit.completedAt === null ? null : toIso(audit.completedAt)
        });
    },

    listFetchAudits() {
      return database
        .prepare("select * from fetch_audit order by started_at asc")
        .all()
        .map((row) => fetchAuditFromRow(row as FetchAuditRow));
    },

    saveFeedbackEvent(event) {
      database
        .prepare(
          `insert into feedback_events
           (id, profile_id, candidate_fullname, action, reason, created_at)
           values
           (@id, @profileId, @candidateFullname, @action, @reason, @createdAt)`
        )
        .run({
          ...event,
          createdAt: toIso(event.createdAt)
        });
    },

    listFeedbackEvents(profileId) {
      return database
        .prepare(
          "select * from feedback_events where profile_id = ? order by created_at asc"
        )
        .all(profileId)
        .map((row) => feedbackEventFromRow(row as FeedbackEventRow));
    },

    saveDigestRun(run) {
      database
        .prepare(
          `insert into digest_runs
           (id, profile_id, window_start, window_end, status, item_count, generated_at, error_summary)
           values
           (@id, @profileId, @windowStart, @windowEnd, @status, @itemCount, @generatedAt, @errorSummary)
           on conflict(id) do update set
             status = excluded.status,
             item_count = excluded.item_count,
             error_summary = excluded.error_summary`
        )
        .run({
          ...run,
          windowStart: toIso(run.windowStart),
          windowEnd: toIso(run.windowEnd),
          generatedAt: toIso(run.generatedAt)
        });
    },

    saveDigestItems(items) {
      const insert = database.prepare(
        `insert into digest_items
         (id, digest_run_id, candidate_fullname, rank, title, subreddit, permalink,
          summary, why_relevant, why_quality, source_pool, created_at)
         values
         (@id, @digestRunId, @candidateFullname, @rank, @title, @subreddit, @permalink,
          @summary, @whyRelevant, @whyQuality, @sourcePool, @createdAt)
         on conflict(id) do update set
           rank = excluded.rank,
           title = excluded.title,
           summary = excluded.summary,
           why_relevant = excluded.why_relevant,
           why_quality = excluded.why_quality`
      );

      const save = database.transaction(() => {
        for (const item of items) {
          insert.run({
            ...item,
            whyRelevant: stringifyList(item.whyRelevant),
            whyQuality: stringifyList(item.whyQuality),
            createdAt: toIso(item.createdAt)
          });
        }
      });

      save();
    },

    getLatestDigestRun(profileId) {
      const row = database
        .prepare(
          "select * from digest_runs where profile_id = ? order by generated_at desc limit 1"
        )
        .get(profileId) as DigestRunRow | undefined;

      return row === undefined ? null : digestRunFromRow(row);
    },

    listDigestItems(digestRunId) {
      return database
        .prepare("select * from digest_items where digest_run_id = ? order by rank asc")
        .all(digestRunId)
        .map((row) => digestItemFromRow(row as DigestItemRow));
    },

    close() {
      database.close();
    }
  };
}

function migrate(database: Database.Database): void {
  database.exec(`
    create table if not exists users (
      id text primary key,
      created_at text not null,
      updated_at text not null
    );

    create table if not exists watch_profiles (
      id text primary key,
      user_id text not null references users(id),
      name text not null,
      cadence text not null check (cadence = 'daily'),
      timezone text not null,
      digest_size integer not null,
      is_active integer not null,
      created_at text not null,
      updated_at text not null
    );

    create table if not exists user_preferences (
      profile_id text primary key references watch_profiles(id),
      positive_topics text not null,
      negative_topics text not null,
      muted_keywords text not null,
      muted_domains text not null,
      muted_subreddits text not null
    );

    create table if not exists watch_profile_subreddits (
      profile_id text not null references watch_profiles(id),
      subreddit text not null,
      tier text not null check (tier = 'core'),
      status text not null,
      added_by text not null,
      position integer primary key autoincrement
    );

    create table if not exists reddit_candidates (
      fullname text primary key,
      subreddit text not null,
      title text not null,
      url text,
      canonical_url text,
      domain text,
      permalink text not null,
      created_utc text not null,
      score integer,
      num_comments integer,
      flair text,
      over18 integer,
      spoiler integer,
      stickied integer,
      locked integer,
      deletion_state text not null,
      first_seen_at text not null,
      last_seen_at text not null
    );

    create table if not exists candidate_content_cache (
      id text primary key,
      candidate_fullname text not null references reddit_candidates(fullname),
      title_snapshot text,
      selftext_preview text,
      raw_excerpt text,
      content_hash text,
      fetched_at text not null,
      expires_at text not null
    );

    create table if not exists fetch_audit (
      id text primary key,
      profile_id text,
      endpoint_class text not null,
      subreddit text,
      status_code integer,
      rate_limit_used real,
      rate_limit_remaining real,
      rate_limit_reset_seconds integer,
      error_code text,
      error_message text,
      started_at text not null,
      completed_at text
    );

    create table if not exists feedback_events (
      id text primary key,
      profile_id text not null references watch_profiles(id),
      candidate_fullname text not null,
      action text not null,
      reason text,
      created_at text not null
    );

    create table if not exists digest_runs (
      id text primary key,
      profile_id text not null references watch_profiles(id),
      window_start text not null,
      window_end text not null,
      status text not null,
      item_count integer not null,
      generated_at text not null,
      error_summary text
    );

    create table if not exists digest_items (
      id text primary key,
      digest_run_id text not null references digest_runs(id),
      candidate_fullname text not null,
      rank integer not null,
      title text not null,
      subreddit text not null,
      permalink text not null,
      summary text,
      why_relevant text not null,
      why_quality text not null,
      source_pool text not null,
      created_at text not null
    );
  `);
}

function watchProfileFromRow(row: WatchProfileRow): WatchProfile {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    cadence: row.cadence,
    timezone: row.timezone,
    digestSize: row.digest_size,
    isActive: row.is_active === 1,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at)
  };
}

function resolveDatabasePath(databaseUrl: string): string {
  if (databaseUrl === ":memory:" || databaseUrl === "file::memory:") {
    return ":memory:";
  }

  if (databaseUrl.startsWith("file:")) {
    return databaseUrl.slice("file:".length);
  }

  return databaseUrl;
}

function candidateFromRow(row: CandidateRow): RedditCandidateRecord {
  return {
    fullname: row.fullname,
    subreddit: row.subreddit,
    title: row.title,
    url: row.url,
    canonicalUrl: row.canonical_url,
    domain: row.domain,
    permalink: row.permalink,
    createdUtc: new Date(row.created_utc),
    score: row.score,
    numComments: row.num_comments,
    flair: row.flair,
    over18: toNullableBoolean(row.over18),
    spoiler: toNullableBoolean(row.spoiler),
    stickied: toNullableBoolean(row.stickied),
    locked: toNullableBoolean(row.locked),
    deletionState: row.deletion_state,
    firstSeenAt: new Date(row.first_seen_at),
    lastSeenAt: new Date(row.last_seen_at)
  };
}

function fetchAuditFromRow(row: FetchAuditRow): FetchAuditRecord {
  return {
    id: row.id,
    profileId: row.profile_id,
    endpointClass: row.endpoint_class,
    subreddit: row.subreddit,
    statusCode: row.status_code,
    rateLimitUsed: row.rate_limit_used,
    rateLimitRemaining: row.rate_limit_remaining,
    rateLimitResetSeconds: row.rate_limit_reset_seconds,
    errorCode: row.error_code,
    errorMessage: row.error_message,
    startedAt: new Date(row.started_at),
    completedAt: row.completed_at === null ? null : new Date(row.completed_at)
  };
}

function contentCacheFromRow(row: ContentCacheRow): CandidateContentCacheRecord {
  return {
    id: row.id,
    candidateFullname: row.candidate_fullname,
    titleSnapshot: row.title_snapshot,
    selftextPreview: row.selftext_preview,
    rawExcerpt: row.raw_excerpt,
    contentHash: row.content_hash,
    fetchedAt: new Date(row.fetched_at),
    expiresAt: new Date(row.expires_at)
  };
}

function feedbackEventFromRow(row: FeedbackEventRow): FeedbackEventRecord {
  return {
    id: row.id,
    profileId: row.profile_id,
    candidateFullname: row.candidate_fullname,
    action: row.action,
    reason: row.reason,
    createdAt: new Date(row.created_at)
  };
}

function digestRunFromRow(row: DigestRunRow): DigestRunRecord {
  return {
    id: row.id,
    profileId: row.profile_id,
    windowStart: new Date(row.window_start),
    windowEnd: new Date(row.window_end),
    status: row.status,
    itemCount: row.item_count,
    generatedAt: new Date(row.generated_at),
    errorSummary: row.error_summary
  };
}

function digestItemFromRow(row: DigestItemRow): DigestItemRecord {
  return {
    id: row.id,
    digestRunId: row.digest_run_id,
    candidateFullname: row.candidate_fullname,
    rank: row.rank,
    title: row.title,
    subreddit: row.subreddit,
    permalink: row.permalink,
    summary: row.summary,
    whyRelevant: parseList(row.why_relevant),
    whyQuality: parseList(row.why_quality),
    sourcePool: row.source_pool,
    createdAt: new Date(row.created_at)
  };
}

function toIso(date: Date): string {
  return date.toISOString();
}

function stringifyList(values: string[]): string {
  return JSON.stringify(values);
}

function parseList(value: string): string[] {
  const parsed = JSON.parse(value) as unknown;
  return Array.isArray(parsed) && parsed.every((item) => typeof item === "string")
    ? parsed
    : [];
}

function fromBoolean(value: boolean): number {
  return value ? 1 : 0;
}

function fromNullableBoolean(value: boolean | null): number | null {
  return value === null ? null : fromBoolean(value);
}

function toNullableBoolean(value: number | null): boolean | null {
  return value === null ? null : value === 1;
}
