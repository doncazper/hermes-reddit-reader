import type { RedditCandidateRecord } from "../db/sqlite-repository.js";

export interface DeduplicationRecord {
  id: string;
  candidateFullname: string;
  canonicalKey: string;
  duplicateGroupId: string;
  duplicateType: "fullname" | "canonical_url" | "title_similarity" | "crosspost";
  isCanonical: boolean;
  createdAt: Date;
}

export interface DeduplicationResult {
  canonicalCandidates: RedditCandidateRecord[];
  records: DeduplicationRecord[];
}

export function deduplicateCandidates(
  candidates: RedditCandidateRecord[],
  createdAt: Date = new Date(0)
): DeduplicationResult {
  const byFullname = groupBy(candidates, (candidate) => candidate.fullname);
  const afterFullname = emitGroups(byFullname, "fullname", createdAt, "all");
  const byUrl = groupBy(
    afterFullname.canonicalCandidates,
    (candidate) => candidate.canonicalUrl ?? `no-url:${candidate.fullname}`
  );
  const afterUrl = emitGroups(byUrl, "canonical_url", createdAt, "duplicates-only");
  const byTitle = groupBy(
    afterUrl.canonicalCandidates,
    (candidate) => normalizeTitle(candidate.title)
  );
  const afterTitle = emitGroups(byTitle, "title_similarity", createdAt, "all");

  return {
    canonicalCandidates: afterTitle.canonicalCandidates,
    records: [
      ...afterFullname.records,
      ...afterUrl.records.filter((record) => !record.canonicalKey.startsWith("no-url:")),
      ...afterTitle.records
    ]
  };
}

function groupBy(
  candidates: RedditCandidateRecord[],
  keyFor: (candidate: RedditCandidateRecord) => string
): Map<string, RedditCandidateRecord[]> {
  const groups = new Map<string, RedditCandidateRecord[]>();

  for (const candidate of candidates) {
    const key = keyFor(candidate);
    const existing = groups.get(key) ?? [];
    existing.push(candidate);
    groups.set(key, existing);
  }

  return groups;
}

function emitGroups(
  groups: Map<string, RedditCandidateRecord[]>,
  duplicateType: DeduplicationRecord["duplicateType"],
  createdAt: Date,
  recordMode: "all" | "duplicates-only"
): DeduplicationResult {
  const canonicalCandidates: RedditCandidateRecord[] = [];
  const records: DeduplicationRecord[] = [];

  for (const [key, group] of groups) {
    const canonical = [...group].sort(compareCandidateStrength)[0];

    if (canonical === undefined) {
      continue;
    }

    canonicalCandidates.push(canonical);

    if (group.length <= 1) {
      continue;
    }

    const candidatesToRecord =
      recordMode === "all"
        ? group
        : group.filter((candidate) => candidate.fullname !== canonical.fullname);

    for (const candidate of candidatesToRecord) {
      records.push({
        id: `${duplicateType}_${candidate.fullname}`,
        candidateFullname: candidate.fullname,
        canonicalKey: key,
        duplicateGroupId: `${duplicateType}_${key}`,
        duplicateType,
        isCanonical: candidate.fullname === canonical.fullname,
        createdAt
      });
    }
  }

  return { canonicalCandidates, records };
}

function compareCandidateStrength(
  left: RedditCandidateRecord,
  right: RedditCandidateRecord
): number {
  const leftScore = left.score ?? 0;
  const rightScore = right.score ?? 0;

  if (leftScore !== rightScore) {
    return rightScore - leftScore;
  }

  return left.fullname.localeCompare(right.fullname);
}

function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, "")
    .replace(/\b(releases|release|released)\b/g, "release")
    .replace(/\b(a|an|the)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
