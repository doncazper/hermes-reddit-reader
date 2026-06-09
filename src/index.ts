export { loadConfig } from "./config/config.js";
export type { AppConfig, ConfigInput } from "./config/config.js";
export {
  parseCreateProfileInput,
  parseUpdateProfileInput
} from "./profiles/profile-schemas.js";
export type {
  CreateProfileInput,
  UpdateProfileInput,
  UserPreference,
  WatchProfile
} from "./profiles/profile-schemas.js";
export { createSqliteRepository } from "./db/sqlite-repository.js";
export type {
  FeedbackEventRecord,
  FetchAuditRecord,
  RedditCandidateRecord,
  SqliteRepository,
  UserRecord
} from "./db/sqlite-repository.js";
export {
  createWatchProfile,
  updateWatchProfile
} from "./profiles/watch-profile-service.js";
export type {
  CreateWatchProfileOptions,
  CreateWatchProfileResult,
  UpdateWatchProfileOptions
} from "./profiles/watch-profile-service.js";
export {
  createFakeRedditClient,
  redditPostFixtures
} from "./reddit/fake-reddit-client.js";
export type {
  FakeRedditClientOptions,
  RedditPostFixture
} from "./reddit/fake-reddit-client.js";
export {
  assertAllowedRedditListingRequest,
  buildAllowedSubredditListingPath
} from "./reddit/reddit-client.js";
export type {
  RedditClient,
  RedditEndpointClass,
  RedditHttpMethod,
  RedditListingRequest,
  RedditListingType,
  RedditPost
} from "./reddit/reddit-client.js";
export {
  createReadOnlyRedditClient,
  RedditApiError
} from "./reddit/read-only-reddit-client.js";
export type {
  RedditOAuthConfig,
  RedditRateLimitMetadata
} from "./reddit/read-only-reddit-client.js";
export { createLocalImportRedditClient } from "./reddit/local-import-reddit-client.js";
export type { LocalImportRedditClientOptions } from "./reddit/local-import-reddit-client.js";
export {
  createDisabledRedditClient,
  createRedditClientFromConfig
} from "./reddit/reddit-client-factory.js";
export type { RedditClientFactoryOptions } from "./reddit/reddit-client-factory.js";
export {
  runScheduledCleanup,
  runScheduledCycle,
  runScheduledDigest,
  runScheduledScan
} from "./scheduler/internal-scheduler-adapter.js";
export type {
  ScheduledCleanupOptions,
  ScheduledCleanupResult,
  ScheduledCycleOptions,
  ScheduledCycleResult,
  ScheduledDigestOptions,
  ScheduledDigestProfileResult,
  ScheduledDigestResult,
  ScheduledScanOptions,
  ScheduledScanResult,
  ScheduledTaskBase,
  ScheduledTaskStatus,
  SchedulerClock,
  SchedulerServices
} from "./scheduler/internal-scheduler-adapter.js";
export { normalizeRedditPost } from "./candidates/candidate-normalizer.js";
export type {
  CandidateContentCacheRecord,
  NormalizedRedditPost,
  NormalizeRedditPostOptions
} from "./candidates/candidate-normalizer.js";
export { deduplicateCandidates } from "./dedupe/deduplication-engine.js";
export type {
  DeduplicationRecord,
  DeduplicationResult
} from "./dedupe/deduplication-engine.js";
export { filterCandidate } from "./filters/bad-post-filter.js";
export type {
  CandidateFilterResult,
  FilterState
} from "./filters/bad-post-filter.js";
export { scoreCandidate } from "./scoring/candidate-scoring.js";
export type {
  CandidateScoreRecord,
  ScoreCandidateOptions
} from "./scoring/candidate-scoring.js";
export { composeDigest } from "./digests/digest-composer.js";
export type {
  ComposeDigestOptions,
  ComposeDigestResult,
  DigestItemRecord,
  DigestRunRecord
} from "./digests/digest-composer.js";
export { recordFeedback } from "./feedback/feedback-service.js";
export type { RecordFeedbackOptions } from "./feedback/feedback-service.js";
export { cleanupExpiredContent } from "./retention/retention-cleanup.js";
export type {
  CleanupExpiredContentOptions,
  CleanupExpiredContentResult
} from "./retention/retention-cleanup.js";
export { scanCoreSubreddits } from "./scanner/scan-orchestrator.js";
export type {
  ScanCoreSubredditsOptions,
  ScanCoreSubredditsResult
} from "./scanner/scan-orchestrator.js";
export {
  redditWatchFeedback,
  redditWatchGetDigest
} from "./api/reddit-watch-api.js";
export type {
  RedditWatchDigestItem,
  RedditWatchGetDigestInput,
  RedditWatchGetDigestResult
} from "./api/reddit-watch-api.js";
