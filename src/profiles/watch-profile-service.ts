import { randomUUID } from "node:crypto";

import type { SqliteRepository } from "../db/sqlite-repository.js";
import { ProfileExistsError, ProfileNotFoundError } from "../errors/errors.js";
import type { UserPreference, WatchProfile } from "./profile-schemas.js";
import {
  parseCreateProfileInput,
  parseUpdateProfileInput
} from "./profile-schemas.js";

export interface CreateWatchProfileOptions {
  input: unknown;
  idGenerator?: () => string;
  now?: () => Date;
}

export interface UpdateWatchProfileOptions {
  profileId: string;
  input: unknown;
  now?: () => Date;
}

export interface CreateWatchProfileResult {
  profileId: string;
  status: "active";
  coreSubreddits: string[];
  cadence: "daily";
}

export function createWatchProfile(
  repository: SqliteRepository,
  options: CreateWatchProfileOptions
): CreateWatchProfileResult {
  const input = parseCreateProfileInput(options.input);
  const existingProfile = repository.findActiveProfileByUserId(input.userId);

  if (existingProfile !== null) {
    throw new ProfileExistsError();
  }

  const now = options.now?.() ?? new Date();
  const profileId = options.idGenerator?.() ?? randomUUID();

  repository.saveUser({
    id: input.userId,
    createdAt: now,
    updatedAt: now
  });
  repository.saveWatchProfile({
    id: profileId,
    userId: input.userId,
    name: input.name,
    cadence: "daily",
    timezone: input.timezone,
    digestSize: input.digestSize,
    isActive: true,
    createdAt: now,
    updatedAt: now
  });
  repository.saveProfileSubreddits(profileId, input.coreSubreddits);
  repository.saveUserPreference({
    profileId,
    positiveTopics: input.positiveTopics,
    negativeTopics: input.negativeTopics,
    mutedKeywords: input.mutedKeywords,
    mutedDomains: input.mutedDomains,
    mutedSubreddits: input.mutedSubreddits
  });

  return {
    profileId,
    status: "active",
    coreSubreddits: input.coreSubreddits,
    cadence: "daily"
  };
}

export function updateWatchProfile(
  repository: SqliteRepository,
  options: UpdateWatchProfileOptions
): WatchProfile {
  const input = parseUpdateProfileInput(options.input);
  const existingProfile = repository.getWatchProfile(options.profileId);

  if (existingProfile === null) {
    throw new ProfileNotFoundError(options.profileId);
  }

  const updatedAt = options.now?.() ?? new Date();
  const updatedProfile: WatchProfile = {
    ...existingProfile,
    name: input.name ?? existingProfile.name,
    timezone: input.timezone ?? existingProfile.timezone,
    digestSize: input.digestSize ?? existingProfile.digestSize,
    updatedAt
  };
  const existingPreference =
    repository.getUserPreference(options.profileId) ??
    emptyPreference(options.profileId);

  repository.saveWatchProfile(updatedProfile);

  if (input.coreSubreddits !== undefined) {
    repository.saveProfileSubreddits(options.profileId, input.coreSubreddits);
  }

  repository.saveUserPreference({
    profileId: options.profileId,
    positiveTopics: input.positiveTopics ?? existingPreference.positiveTopics,
    negativeTopics: input.negativeTopics ?? existingPreference.negativeTopics,
    mutedKeywords: input.mutedKeywords ?? existingPreference.mutedKeywords,
    mutedDomains: input.mutedDomains ?? existingPreference.mutedDomains,
    mutedSubreddits: input.mutedSubreddits ?? existingPreference.mutedSubreddits
  });

  return updatedProfile;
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
