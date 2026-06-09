# Reddit Setup

This project supports three Reddit runtime access modes through `REDDIT_ACCESS_MODE`:

| Mode           | Behavior                                                                    | Live Reddit Access |
| -------------- | --------------------------------------------------------------------------- | ------------------ |
| `disabled`     | Safest default. The runtime client fails explicitly before fetching Reddit. | No                 |
| `local_import` | Uses caller-provided Reddit-like records through the local import client.   | No                 |
| `oauth`        | Uses Reddit OAuth and the read-only runtime client factory.                 | Yes                |

Use `.env.example` as a fake-value reference only. Do not commit real `.env` files, OAuth secrets, tokens, client IDs, usernames, refresh tokens, or production values.

## Required Runtime Variables

| Variable                  | Required         | Notes                                                                                      |
| ------------------------- | ---------------- | ------------------------------------------------------------------------------------------ |
| `REDDIT_ACCESS_MODE`      | Yes              | `disabled`, `local_import`, or `oauth`. Defaults to `disabled` if omitted by `loadConfig`. |
| `REDDIT_APP_TYPE`         | Only for `oauth` | `script` or `installed`. Defaults to `script`.                                             |
| `REDDIT_CLIENT_ID`        | Only for `oauth` | Reddit OAuth client ID. Must come from local env or approved secret storage.               |
| `REDDIT_CLIENT_SECRET`    | Script OAuth     | Reddit OAuth client secret for local script apps. Never log or commit this value.          |
| `REDDIT_REDIRECT_URI`     | Installed OAuth  | Redirect URI for installed-app style OAuth configuration.                                  |
| `REDDIT_USER_AGENT`       | Only for `oauth` | Descriptive User-Agent for Reddit API requests.                                            |
| `REDDIT_ALLOWED_SUBREDDITS` | Only for `oauth` | Comma-separated subreddit allowlist required before any live Reddit read.                 |
| `DATABASE_URL`            | Yes              | SQLite file URL or other supported repository URL.                                         |
| `SCAN_INTERVAL_MINUTES`   | Yes              | Scheduled scan interval.                                                                   |
| `CONTENT_CACHE_TTL_HOURS` | Yes              | Short-lived Reddit content cache TTL.                                                      |
| `DIGEST_DEFAULT_SIZE`     | Yes              | Default maximum digest item count.                                                         |
| `MIN_RELEVANCE_SCORE`     | Yes              | Minimum relevance threshold.                                                               |
| `MIN_QUALITY_SCORE`       | Yes              | Minimum quality threshold.                                                                 |
| `MAX_AD_SPAM_RISK`        | Yes              | Maximum ad/spam risk threshold.                                                            |

## Disabled Mode

`REDDIT_ACCESS_MODE=disabled` is the safest default. It prevents live Reddit access and returns an explicit runtime error if a scan attempts to fetch posts. Normal local development and CI can use this mode without Reddit credentials.

## Local Import Mode

`REDDIT_ACCESS_MODE=local_import` preserves the scanner-facing `fetchSubredditPosts(subreddit)` interface while using caller-provided records. It does not fetch from Reddit, does not scrape Reddit, and does not require OAuth credentials.

Local import data is passed to `createRedditClientFromConfig` as `localImportListings`; there is no env var for local import file paths in the current implementation.

## OAuth Mode

`REDDIT_ACCESS_MODE=oauth` enables live read-only Reddit API access. It requires:

- `REDDIT_APP_TYPE`
- `REDDIT_CLIENT_ID`
- `REDDIT_USER_AGENT`
- `REDDIT_ALLOWED_SUBREDDITS`

For local self-hosted use, set `REDDIT_APP_TYPE=script`. Script mode also requires `REDDIT_CLIENT_SECRET` and is intended for users bringing their own local credentials. Keep the secret in local env or approved secret storage only.

For distributed or non-secret clients, set `REDDIT_APP_TYPE=installed`. Installed mode does not require `REDDIT_CLIENT_SECRET`; leave it empty or unset. It requires `REDDIT_REDIRECT_URI` so the runtime configuration matches installed-app style OAuth setup. The current implementation uses read-only app access and does not implement a user authorization-code callback, refresh-token storage, or state-validation flow.

The OAuth client requests read-only access and only exposes the scanner-facing read method. It does not expose post, comment, vote, subscribe, message, delete, or moderation methods.

## Allowlist

Reddit access uses two allowlists:

- The endpoint allowlist is code-enforced and cannot be widened through environment variables.
- The live subreddit allowlist is configured through `REDDIT_ALLOWED_SUBREDDITS` and is required for `REDDIT_ACCESS_MODE=oauth`.

The MVP endpoint allowlist allows only:

| Endpoint Class      | Method | Path Shape                              |
| ------------------- | ------ | --------------------------------------- |
| `subreddit_listing` | `GET`  | `/r/{subreddit}/new.json?limit={limit}` |

Subreddit names are validated before reads. Unsupported endpoint classes, non-`GET` methods, unsupported listing types, invalid subreddit names, and write-like paths are rejected before network execution.

In OAuth mode, `REDDIT_ALLOWED_SUBREDDITS` is checked before OAuth token fetches and before Reddit API reads. A watch profile can request only subreddits that also pass this configured allowlist. The implementation does not read `REDDIT_REFRESH_TOKEN`; OAuth uses the configured app credentials for the current read-only MVP.

## Rate-Limit Metadata

The OAuth client parses Reddit rate-limit headers when Reddit returns them:

- `x-ratelimit-used`
- `x-ratelimit-remaining`
- `x-ratelimit-reset`

Successful OAuth client reads expose the last parsed rate-limit values through `getLastRateLimit()`. Scanner failures persist sanitized rate-limit metadata in fetch audit records when available. Raw Reddit response bodies and OAuth secrets are not logged or stored in audit records.

## Live Smoke Test

The live Reddit OAuth smoke test is documented separately in `docs/reddit-live-smoke.md`.

Normal CI must not require Reddit credentials. The smoke test is skipped unless all are true:

- `RUN_REDDIT_LIVE_SMOKE=1`
- Real `REDDIT_CLIENT_ID`
- Real `REDDIT_USER_AGENT`
- Real `REDDIT_ALLOWED_SUBREDDITS`
- For `REDDIT_APP_TYPE=script`, real `REDDIT_CLIENT_SECRET`
- For `REDDIT_APP_TYPE=installed`, real `REDDIT_REDIRECT_URI`

Fake values from `.env.example` must not run the live smoke test.

## Safety Guarantees

The MVP Reddit integration does not:

- scrape Reddit HTML
- create posts
- create comments
- vote
- subscribe
- send messages
- perform moderation actions
- delete Reddit content
