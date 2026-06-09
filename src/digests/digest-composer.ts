import type { RedditCandidateRecord } from "../db/sqlite-repository.js";
import type { CandidateScoreRecord } from "../scoring/candidate-scoring.js";

export interface DigestRunRecord {
  id: string;
  profileId: string;
  windowStart: Date;
  windowEnd: Date;
  status: "created" | "partial" | "failed" | "delivered";
  itemCount: number;
  generatedAt: Date;
  errorSummary: string | null;
}

export interface DigestItemRecord {
  id: string;
  digestRunId: string;
  candidateFullname: string;
  rank: number;
  title: string;
  subreddit: string;
  permalink: string;
  summary: string | null;
  whyRelevant: string[];
  whyQuality: string[];
  sourcePool: "core";
  createdAt: Date;
}

export interface ComposeDigestOptions {
  profileId: string;
  digestSize: number;
  windowStart: Date;
  windowEnd: Date;
  generatedAt: Date;
  candidates: RedditCandidateRecord[];
  scores: CandidateScoreRecord[];
  minFinalScore: number;
}

export interface ComposeDigestResult {
  run: DigestRunRecord;
  items: DigestItemRecord[];
}

export function composeDigest(options: ComposeDigestOptions): ComposeDigestResult {
  const digestRunId = `digest_${options.profileId}_${options.generatedAt.toISOString()}`;
  const candidatesByFullname = new Map(
    options.candidates.map((candidate) => [candidate.fullname, candidate])
  );
  const eligibleScores = options.scores
    .filter(
      (score) =>
        score.filterState === "eligible" && score.finalScore >= options.minFinalScore
    )
    .sort((left, right) => right.finalScore - left.finalScore)
    .slice(0, options.digestSize);

  const items = eligibleScores.flatMap((score, index) => {
    const candidate = candidatesByFullname.get(score.candidateFullname);

    if (candidate === undefined) {
      return [];
    }

    return [
      {
        id: `digest_item_${candidate.fullname}`,
        digestRunId,
        candidateFullname: candidate.fullname,
        rank: index + 1,
        title: candidate.title,
        subreddit: candidate.subreddit,
        permalink: candidate.permalink,
        summary: candidate.title,
        whyRelevant: score.scoringReasons.filter((reason) =>
          reason.includes("topic")
        ),
        whyQuality: score.scoringReasons.filter((reason) =>
          reason.includes("discussion")
        ),
        sourcePool: "core" as const,
        createdAt: options.generatedAt
      }
    ];
  });

  return {
    run: {
      id: digestRunId,
      profileId: options.profileId,
      windowStart: options.windowStart,
      windowEnd: options.windowEnd,
      status: "created",
      itemCount: items.length,
      generatedAt: options.generatedAt,
      errorSummary: null
    },
    items
  };
}
