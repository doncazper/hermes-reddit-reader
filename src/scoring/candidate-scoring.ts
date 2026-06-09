import type { RedditCandidateRecord } from "../db/sqlite-repository.js";
import type { CandidateFilterResult, FilterState } from "../filters/bad-post-filter.js";
import type { UserPreference } from "../profiles/profile-schemas.js";

export interface CandidateScoreRecord {
  id: string;
  profileId: string;
  candidateFullname: string;
  relevanceScore: number;
  qualityScore: number;
  adSpamRisk: number;
  noveltyScore: number;
  finalScore: number;
  filterState: FilterState;
  filterReasons: string[];
  scoringReasons: string[];
  scoredAt: Date;
}

export interface ScoreCandidateOptions {
  profileId: string;
  candidate: RedditCandidateRecord;
  preference: UserPreference;
  filter: CandidateFilterResult;
  seenCanonicalUrls: Set<string>;
  scoredAt: Date;
}

export function scoreCandidate(options: ScoreCandidateOptions): CandidateScoreRecord {
  const relevance = relevanceScore(options.candidate, options.preference);
  const quality = qualityScore(options.candidate);
  const adSpamRisk = adSpamRiskScore(options.filter.reasons);
  const novelty = noveltyScore(options.candidate, options.seenCanonicalUrls);
  const finalScore =
    options.filter.filterState === "excluded"
      ? 0
      : roundScore(relevance * 0.4 + quality * 0.35 + novelty * 0.2 + (1 - adSpamRisk) * 0.05);

  return {
    id: `score_${options.profileId}_${options.candidate.fullname}`,
    profileId: options.profileId,
    candidateFullname: options.candidate.fullname,
    relevanceScore: relevance,
    qualityScore: quality,
    adSpamRisk,
    noveltyScore: novelty,
    finalScore,
    filterState: options.filter.filterState,
    filterReasons: options.filter.reasons,
    scoringReasons: scoringReasons(options.candidate, options.preference, quality),
    scoredAt: options.scoredAt
  };
}

function relevanceScore(
  candidate: RedditCandidateRecord,
  preference: UserPreference
): number {
  const text = candidate.title.toLowerCase();
  const matches = preference.positiveTopics.filter((topic) =>
    text.includes(topic.toLowerCase())
  ).length;

  if (matches === 0) {
    return 0.35;
  }

  return roundScore(Math.min(1, 0.5 + matches * 0.3));
}

function qualityScore(candidate: RedditCandidateRecord): number {
  const score = candidate.score ?? 0;
  const comments = candidate.numComments ?? 0;

  if (score >= 100 && comments >= 20) {
    return 0.9;
  }

  if (score >= 20 && comments >= 5) {
    return 0.7;
  }

  if (score >= 5 || comments >= 3) {
    return 0.45;
  }

  return 0.2;
}

function adSpamRiskScore(reasons: string[]): number {
  if (reasons.includes("low_quality_promotion")) {
    return 0.9;
  }

  if (reasons.includes("referral_or_affiliate") || reasons.includes("promotional")) {
    return 0.8;
  }

  return 0;
}

function noveltyScore(
  candidate: RedditCandidateRecord,
  seenCanonicalUrls: Set<string>
): number {
  return candidate.canonicalUrl !== null && seenCanonicalUrls.has(candidate.canonicalUrl)
    ? 0
    : 1;
}

function scoringReasons(
  candidate: RedditCandidateRecord,
  preference: UserPreference,
  quality: number
): string[] {
  const reasons: string[] = [];
  const text = candidate.title.toLowerCase();

  if (
    preference.positiveTopics.some((topic) => text.includes(topic.toLowerCase()))
  ) {
    reasons.push("matched_positive_topic");
  }

  if (quality >= 0.7) {
    reasons.push("substantive_discussion");
  }

  return reasons;
}

function roundScore(value: number): number {
  return Math.round(value * 100) / 100;
}
