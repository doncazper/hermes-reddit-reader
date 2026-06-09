import type { RedditCandidateRecord } from "../db/sqlite-repository.js";
import type { UserPreference } from "../profiles/profile-schemas.js";

export type FilterState = "eligible" | "excluded" | "downgraded";

export interface CandidateFilterResult {
  filterState: FilterState;
  reasons: string[];
}

const promotionalTerms = [
  "affiliate",
  "deal",
  "discount",
  "launching my product",
  "please upvote",
  "promo",
  "referral",
  "use my referral"
];

export function filterCandidate(
  candidate: RedditCandidateRecord,
  preference: UserPreference
): CandidateFilterResult {
  const reasons = new Set<string>();
  const searchableText = `${candidate.title} ${candidate.url ?? ""} ${candidate.flair ?? ""}`.toLowerCase();
  const domain = candidate.domain?.toLowerCase() ?? "";

  if (candidate.deletionState === "deleted") {
    reasons.add("deleted");
  }

  if (candidate.deletionState === "removed") {
    reasons.add("removed");
  }

  if (preference.mutedDomains.includes(domain)) {
    reasons.add("muted_domain");
  }

  if (preference.mutedSubreddits.includes(candidate.subreddit)) {
    reasons.add("muted_subreddit");
  }

  if (containsAny(searchableText, preference.mutedKeywords)) {
    reasons.add("muted_keyword");
  }

  if (containsAny(searchableText, preference.negativeTopics)) {
    reasons.add("negative_topic");
  }

  if (searchableText.includes("ref=") || containsAny(searchableText, ["affiliate", "referral"])) {
    reasons.add("referral_or_affiliate");
  }

  if (containsAny(searchableText, promotionalTerms)) {
    reasons.add("promotional");
  }

  if ((candidate.score ?? 0) <= 3 && (candidate.numComments ?? 0) <= 1 && reasons.has("promotional")) {
    reasons.add("low_quality_promotion");
  }

  return {
    filterState: reasons.size > 0 ? "excluded" : "eligible",
    reasons: [...reasons]
  };
}

function containsAny(text: string, terms: string[]): boolean {
  return terms.some((term) => text.includes(term.toLowerCase()));
}
