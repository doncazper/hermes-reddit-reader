import type { SqliteRepository } from "../db/sqlite-repository.js";

export interface CleanupExpiredContentOptions {
  now: Date;
}

export interface CleanupExpiredContentResult {
  deletedCount: number;
}

export function cleanupExpiredContent(
  repository: SqliteRepository,
  options: CleanupExpiredContentOptions
): CleanupExpiredContentResult {
  return {
    deletedCount: repository.deleteExpiredContentCache(options.now)
  };
}
