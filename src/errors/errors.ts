export class AppError extends Error {
  public constructor(
    public readonly code: string,
    message: string
  ) {
    super(`${code}: ${message}`);
  }
}

export class ValidationError extends AppError {
  public constructor(message: string) {
    super("VALIDATION_ERROR", message);
  }
}

export class ProfileExistsError extends AppError {
  public constructor() {
    super("PROFILE_EXISTS", "An active watch profile already exists for this user");
  }
}

export class ProfileNotFoundError extends AppError {
  public constructor(profileId: string) {
    super("PROFILE_NOT_FOUND", `Watch profile not found: ${profileId}`);
  }
}

export class AccessDeniedError extends AppError {
  public constructor() {
    super("ACCESS_DENIED", "User cannot access this resource");
  }
}
