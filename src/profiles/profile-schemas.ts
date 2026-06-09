import { z } from "zod";

import { ValidationError } from "../errors/errors.js";

const subredditPattern = /^[A-Za-z0-9_]{2,21}$/;
const domainPattern =
  /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;

const timezones = new Set(Intl.supportedValuesOf("timeZone"));

const trimmedString = z.string().trim();
const nonEmptyTrimmedString = trimmedString.min(1).max(120);
const topicString = trimmedString.min(1).max(120);
const subredditName = trimmedString.regex(subredditPattern);
const domainName = trimmedString
  .toLowerCase()
  .regex(domainPattern, "Expected a normalized domain name");
const timezoneName = trimmedString.refine(
  (timezone) => timezone === "UTC" || timezones.has(timezone),
  "Expected an IANA timezone"
);

const optionalStringList = z
  .array(topicString)
  .max(100)
  .optional()
  .default([]);

const optionalSubredditList = z
  .array(subredditName)
  .max(100)
  .optional()
  .default([]);

const updateStringList = z.array(topicString).max(100).optional();
const updateSubredditList = z.array(subredditName).max(100).optional();

const createProfileInputSchema = z
  .object({
    user_id: nonEmptyTrimmedString,
    name: nonEmptyTrimmedString,
    core_subreddits: z.array(subredditName).min(1).max(100),
    positive_topics: optionalStringList,
    negative_topics: optionalStringList,
    muted_keywords: optionalStringList,
    muted_domains: z.array(domainName).max(100).optional().default([]),
    muted_subreddits: optionalSubredditList,
    timezone: timezoneName,
    digest_size: z.number().int().min(1).max(100)
  })
  .transform((input) => ({
    userId: input.user_id,
    name: input.name,
    coreSubreddits: input.core_subreddits,
    positiveTopics: input.positive_topics,
    negativeTopics: input.negative_topics,
    mutedKeywords: input.muted_keywords,
    mutedDomains: input.muted_domains,
    mutedSubreddits: input.muted_subreddits,
    timezone: input.timezone,
    digestSize: input.digest_size,
    cadence: "daily" as const
  }));

const updateProfileInputSchema = z
  .object({
    name: nonEmptyTrimmedString.optional(),
    core_subreddits: z.array(subredditName).min(1).max(100).optional(),
    positive_topics: updateStringList,
    negative_topics: updateStringList,
    muted_keywords: updateStringList,
    muted_domains: z.array(domainName).max(100).optional(),
    muted_subreddits: updateSubredditList,
    timezone: timezoneName.optional(),
    digest_size: z.number().int().min(1).max(100).optional()
  })
  .transform((input) => ({
    ...(input.name === undefined ? {} : { name: input.name }),
    ...(input.core_subreddits === undefined
      ? {}
      : { coreSubreddits: input.core_subreddits }),
    ...(input.positive_topics === undefined
      ? {}
      : { positiveTopics: input.positive_topics }),
    ...(input.negative_topics === undefined
      ? {}
      : { negativeTopics: input.negative_topics }),
    ...(input.muted_keywords === undefined
      ? {}
      : { mutedKeywords: input.muted_keywords }),
    ...(input.muted_domains === undefined
      ? {}
      : { mutedDomains: input.muted_domains }),
    ...(input.muted_subreddits === undefined
      ? {}
      : { mutedSubreddits: input.muted_subreddits }),
    ...(input.timezone === undefined ? {} : { timezone: input.timezone }),
    ...(input.digest_size === undefined ? {} : { digestSize: input.digest_size })
  }));

export type CreateProfileInput = z.infer<typeof createProfileInputSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileInputSchema>;

export interface WatchProfile {
  id: string;
  userId: string;
  name: string;
  cadence: "daily";
  timezone: string;
  digestSize: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface UserPreference {
  profileId: string;
  positiveTopics: string[];
  negativeTopics: string[];
  mutedKeywords: string[];
  mutedDomains: string[];
  mutedSubreddits: string[];
}

export function parseCreateProfileInput(input: unknown): CreateProfileInput {
  return parseWithValidationError(createProfileInputSchema, input);
}

export function parseUpdateProfileInput(input: unknown): UpdateProfileInput {
  return parseWithValidationError(updateProfileInputSchema, input);
}

function parseWithValidationError<TSchema extends z.ZodType>(
  schema: TSchema,
  input: unknown
): z.infer<TSchema> {
  const result = schema.safeParse(input);

  if (!result.success) {
    const fields = result.error.issues
      .map((issue) => issue.path.join("."))
      .filter((path) => path.length > 0)
      .sort();

    throw new ValidationError([...new Set(fields)].join(", "));
  }

  return result.data;
}
