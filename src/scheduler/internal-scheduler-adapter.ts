import type { AppConfig } from "../config/config.js";
import type {
  RedditCandidateRecord,
  SqliteRepository
} from "../db/sqlite-repository.js";
import {
  composeDigest,
  type ComposeDigestResult
} from "../digests/digest-composer.js";
import { filterCandidate } from "../filters/bad-post-filter.js";
import {
  createRedditClientFromConfig,
  type RedditClientFactoryOptions
} from "../reddit/reddit-client-factory.js";
import {
  cleanupExpiredContent
} from "../retention/retention-cleanup.js";
import {
  scanCoreSubreddits,
  type ScanCoreSubredditsOptions,
  type ScanCoreSubredditsResult
} from "../scanner/scan-orchestrator.js";
import {
  scoreCandidate,
  type CandidateScoreRecord
} from "../scoring/candidate-scoring.js";

export interface SchedulerClock {
  now(): Date;
}

export type ScheduledTaskStatus = "completed" | "partial" | "failed";

export interface ScheduledTaskBase {
  task: "scan" | "digest" | "cleanup";
  status: ScheduledTaskStatus;
  startedAt: Date;
  completedAt: Date;
  errors: string[];
}

export interface ScheduledScanResult extends ScheduledTaskBase {
  task: "scan";
  redditAccessMode: AppConfig["redditAccessMode"];
  profileResults: ScanCoreSubredditsResult[];
}

export interface ScheduledDigestProfileResult {
  profileId: string;
  status: ScheduledTaskStatus;
  digestRunId: string | null;
  itemCount: number;
  windowStart: Date;
  windowEnd: Date;
  error: string | null;
}

export interface ScheduledDigestResult extends ScheduledTaskBase {
  task: "digest";
  profileResults: ScheduledDigestProfileResult[];
}

export interface ScheduledCleanupResult extends ScheduledTaskBase {
  task: "cleanup";
  deletedCount: number;
}

export interface ScheduledCycleResult {
  status: ScheduledTaskStatus;
  startedAt: Date;
  completedAt: Date;
  scan: ScheduledScanResult;
  digest: ScheduledDigestResult;
  cleanup: ScheduledCleanupResult;
}

export interface SchedulerServices {
  createRedditClientFromConfig?: typeof createRedditClientFromConfig;
  scanCoreSubreddits?: (
    options: ScanCoreSubredditsOptions
  ) => Promise<ScanCoreSubredditsResult>;
  composeDigest?: typeof composeDigest;
  cleanupExpiredContent?: typeof cleanupExpiredContent;
}

export interface ScheduledScanOptions {
  repository: SqliteRepository;
  config: AppConfig;
  profileIds: string[];
  clock?: SchedulerClock;
  redditClientOptions?: RedditClientFactoryOptions;
  services?: SchedulerServices;
}

export interface ScheduledDigestOptions {
  repository: SqliteRepository;
  config: AppConfig;
  profileIds: string[];
  clock?: SchedulerClock;
  services?: SchedulerServices;
}

export interface ScheduledCleanupOptions {
  repository: SqliteRepository;
  clock?: SchedulerClock;
  services?: SchedulerServices;
}

export interface ScheduledCycleOptions
  extends
    ScheduledScanOptions,
    ScheduledDigestOptions,
    ScheduledCleanupOptions {}

const systemClock: SchedulerClock = {
  now: () => new Date()
};

export async function runScheduledScan(
  options: ScheduledScanOptions
): Promise<ScheduledScanResult> {
  const clock = options.clock ?? systemClock;
  const startedAt = clock.now();
  const createClient =
    options.services?.createRedditClientFromConfig ??
    createRedditClientFromConfig;
  const scan = options.services?.scanCoreSubreddits ?? scanCoreSubreddits;
  const redditClient = createClient(
    options.config,
    options.redditClientOptions
  );
  const profileResults: ScanCoreSubredditsResult[] = [];
  const errors: string[] = [];

  for (const profileId of options.profileIds) {
    try {
      profileResults.push(
        await scan({
          repository: options.repository,
          redditClient,
          profileId,
          fetchedAt: startedAt,
          contentCacheTtlHours: options.config.contentCacheTtlHours
        })
      );
    } catch (error) {
      const message = errorMessage(error);
      errors.push(message);
      profileResults.push({
        profileId,
        status: "failed",
        fetchedCount: 0,
        errorCount: 1
      });
    }
  }

  return {
    task: "scan",
    status: aggregateStatus(profileResults.map((result) => result.status)),
    redditAccessMode: options.config.redditAccessMode,
    profileResults,
    startedAt,
    completedAt: clock.now(),
    errors
  };
}

export async function runScheduledDigest(
  options: ScheduledDigestOptions
): Promise<ScheduledDigestResult> {
  const clock = options.clock ?? systemClock;
  const startedAt = clock.now();
  const windowEnd = startedAt;
  const windowStart = new Date(windowEnd.getTime() - 24 * 60 * 60 * 1000);
  const compose = options.services?.composeDigest ?? composeDigest;
  const profileResults: ScheduledDigestProfileResult[] = [];
  const errors: string[] = [];

  for (const profileId of options.profileIds) {
    try {
      const digest = composeScheduledDigest({
        repository: options.repository,
        config: options.config,
        profileId,
        windowStart,
        windowEnd,
        generatedAt: startedAt,
        composeDigest: compose
      });

      options.repository.saveDigestRun(digest.run);
      options.repository.saveDigestItems(digest.items);
      profileResults.push({
        profileId,
        status: "completed",
        digestRunId: digest.run.id,
        itemCount: digest.items.length,
        windowStart,
        windowEnd,
        error: null
      });
    } catch (error) {
      const message = errorMessage(error);
      errors.push(message);
      profileResults.push({
        profileId,
        status: "failed",
        digestRunId: null,
        itemCount: 0,
        windowStart,
        windowEnd,
        error: message
      });
    }
  }

  return {
    task: "digest",
    status: aggregateStatus(profileResults.map((result) => result.status)),
    profileResults,
    startedAt,
    completedAt: clock.now(),
    errors
  };
}

export function runScheduledCleanup(
  options: ScheduledCleanupOptions
): ScheduledCleanupResult {
  const clock = options.clock ?? systemClock;
  const startedAt = clock.now();
  const cleanup =
    options.services?.cleanupExpiredContent ?? cleanupExpiredContent;

  try {
    const result = cleanup(options.repository, { now: startedAt });

    return {
      task: "cleanup",
      status: "completed",
      startedAt,
      completedAt: clock.now(),
      deletedCount: result.deletedCount,
      errors: []
    };
  } catch (error) {
    return {
      task: "cleanup",
      status: "failed",
      startedAt,
      completedAt: clock.now(),
      deletedCount: 0,
      errors: [errorMessage(error)]
    };
  }
}

export async function runScheduledCycle(
  options: ScheduledCycleOptions
): Promise<ScheduledCycleResult> {
  const clock = options.clock ?? systemClock;
  const startedAt = clock.now();
  const scan = await runScheduledScan({ ...options, clock });
  const digest = await runScheduledDigest({ ...options, clock });
  const cleanup = runScheduledCleanup({ ...options, clock });

  return {
    status: aggregateStatus([scan.status, digest.status, cleanup.status]),
    startedAt,
    completedAt: clock.now(),
    scan,
    digest,
    cleanup
  };
}

function composeScheduledDigest(options: {
  repository: SqliteRepository;
  config: AppConfig;
  profileId: string;
  windowStart: Date;
  windowEnd: Date;
  generatedAt: Date;
  composeDigest: typeof composeDigest;
}): ComposeDigestResult {
  const profile = options.repository.getWatchProfile(options.profileId);
  if (profile === null) {
    throw new Error(`Profile not found: ${options.profileId}`);
  }

  const preference = options.repository.getUserPreference(options.profileId);
  if (preference === null) {
    throw new Error(`User preference not found: ${options.profileId}`);
  }

  const candidates = selectDigestCandidates({
    repository: options.repository,
    profileId: options.profileId,
    windowStart: options.windowStart,
    windowEnd: options.windowEnd
  });
  const scores = scoreCandidates({
    profileId: options.profileId,
    candidates,
    preference,
    scoredAt: options.generatedAt
  });

  return options.composeDigest({
    profileId: options.profileId,
    digestSize: profile.digestSize || options.config.digestDefaultSize,
    windowStart: options.windowStart,
    windowEnd: options.windowEnd,
    generatedAt: options.generatedAt,
    candidates,
    scores,
    minFinalScore: Math.max(
      options.config.minRelevanceScore,
      options.config.minQualityScore
    )
  });
}

function selectDigestCandidates(options: {
  repository: SqliteRepository;
  profileId: string;
  windowStart: Date;
  windowEnd: Date;
}): RedditCandidateRecord[] {
  const subreddits = new Set(
    options.repository.listProfileSubreddits(options.profileId)
  );

  return options.repository
    .listCandidates()
    .filter((candidate) => subreddits.has(candidate.subreddit))
    .filter(
      (candidate) =>
        candidate.createdUtc >= options.windowStart &&
        candidate.createdUtc <= options.windowEnd
    );
}

function scoreCandidates(options: {
  profileId: string;
  candidates: RedditCandidateRecord[];
  preference: NonNullable<ReturnType<SqliteRepository["getUserPreference"]>>;
  scoredAt: Date;
}): CandidateScoreRecord[] {
  const seenCanonicalUrls = new Set<string>();

  return options.candidates.map((candidate) => {
    const score = scoreCandidate({
      profileId: options.profileId,
      candidate,
      preference: options.preference,
      filter: filterCandidate(candidate, options.preference),
      seenCanonicalUrls,
      scoredAt: options.scoredAt
    });

    if (candidate.canonicalUrl !== null) {
      seenCanonicalUrls.add(candidate.canonicalUrl);
    }

    return score;
  });
}

function aggregateStatus(statuses: ScheduledTaskStatus[]): ScheduledTaskStatus {
  if (statuses.length === 0) {
    return "completed";
  }

  if (statuses.every((status) => status === "completed")) {
    return "completed";
  }

  if (statuses.every((status) => status === "failed")) {
    return "failed";
  }

  return "partial";
}

function errorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "Unknown scheduled task error";
}
