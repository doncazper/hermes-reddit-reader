---
name: reddit-reader
description: "Reddit monitoring and digest service — read-only RSS/scanner for configured subreddits."
version: 0.1.0
author: sambehdjou
license: MIT
platforms: [linux, macos]
metadata:
  hermes:
    tags: [reddit, social-media, rss, monitoring, digest, MCP]
---

# Reddit Reader — Read-Only Reddit Monitoring & Digest Service

A read-only Reddit monitoring and digest service for Hermes Agent. Monitors user-selected core subreddits, normalizes/filters/scores candidate posts, excludes spammy/promotional/duplicate/deleted content, and generates daily Hermes-native digests with reasons for inclusion and Reddit permalinks.

## References

- `docs/reddit-setup.md` — access modes, environment variables, rate-limit metadata, safety guarantees
- `index.ts` — application entrypoint and MCP server setup
- `config/config.ts` — configuration loading and validation
- `api/reddit-watch-api.ts` — Hermes-facing API/tool interface handlers

## Prerequisites

1. **Node.js 22 LTS** (`node --version` to verify)
2. **pnpm** installed (`pnpm --version` to verify)
3. Required npm dependencies: `better-sqlite3`, `zod`, `tsx`

### Installation

```bash
cd ~/.hermes/skills/reddit-reader
pnpm install
pnpm build   # compile TypeScript (optional; tsx can run directly)
```

> **Pitfall when copying a project into this skill:** Source files are copied flat into the skill directory root, not under a `src/` subdirectory. All module path references in SKILL.md and code must use relative paths without `src/`. For example: `index.ts` (not `src/index.ts`), `config/config.ts` (not `src/config/config.ts`).

## Configuration Setup

Copy `.env.example` to `.env` and configure:

```bash
cp .env.example .env
# Edit .env with your settings
```

### Access Modes (`REDDIT_ACCESS_MODE`)

| Mode           | Behavior                                                              | Live Reddit Access |
| -------------- | --------------------------------------------------------------------- | ------------------ |
| `disabled`     | Safest default. Fails explicitly before fetching Reddit.              | No                 |
| `local_import` | Uses caller-provided Reddit-like records through the local import client. | No             |
| `oauth`        | Uses Reddit OAuth and the read-only runtime client factory.           | Yes                |

**Required variables:**

- `REDDIT_ACCESS_MODE` — one of `disabled`, `local_import`, or `oauth`. Defaults to `disabled` if omitted.
- `DATABASE_URL` — SQLite file URL (e.g., `file:./hermes-reddit-reader.db`)
- `SCAN_INTERVAL_MINUTES` — scheduled scan interval
- `CONTENT_CACHE_TTL_HOURS` — short-lived Reddit content cache TTL

**OAuth mode additional variables:**

| Variable                  | Required         | Notes                                                                                      |
| ------------------------- | ---------------- | ------------------------------------------------------------------------------------------ |
| `REDDIT_APP_TYPE`         | Only for `oauth` | `script` or `installed`. Defaults to `script`.                                             |
| `REDDIT_CLIENT_ID`        | Only for `oauth` | Reddit OAuth client ID. Must come from local env or approved secret storage.               |
| `REDDIT_CLIENT_SECRET`    | Script OAuth     | Reddit OAuth client secret for local script apps. Never log or commit this value.          |
| `REDDIT_REDIRECT_URI`     | Installed OAuth  | Redirect URI for installed-app style OAuth configuration.                                  |
| `REDDIT_USER_AGENT`       | Only for `oauth` | Descriptive User-Agent for Reddit API requests.                                            |
| `REDDIT_ALLOWED_SUBREDDITS` | Only for `oauth` | Comma-separated subreddit allowlist required before any live Reddit read.                 |

### Optional Variables

| Variable                  | Default     | Notes                                                                                      |
| ------------------------- | ----------- | ------------------------------------------------------------------------------------------ |
| `DIGEST_DEFAULT_SIZE`     | 20          | Default maximum digest item count.                                                         |
| `MIN_RELEVANCE_SCORE`     | 0.35        | Minimum relevance threshold.                                                               |
| `MIN_QUALITY_SCORE`       | 0.4         | Minimum quality threshold.                                                                 |
| `MAX_AD_SPAM_RISK`        | 0.7         | Maximum ad/spam risk threshold.                                                            |

## Running the Service

### Development (direct via tsx)

```bash
pnpm dev    # runs: tsx index.ts
```

### Production (compiled)

```bash
pnpm build  # compiles to dist/
# Then run with Node directly from compiled output
```

### As an MCP Server

The service can be started as an MCP server for Hermes Agent integration. See `index.ts` for the MCP entry point and tool registration:

```bash
# Start MCP mode (requires REDDIT_ACCESS_MODE=oauth configured)
REDDIT_ACCESS_MODE=oauth pnpm dev
```

## Key Modules

| Module | Purpose |
|--------|---------|
| `reddit/` | Read-only Reddit API client and OAuth handling |
| `profiles/` | Watch profile management (subreddit configuration) |
| `scanner/` | Scan pipeline orchestration for a profile |
| `filters/` | Bad-post, spam, promotional content filters |
| `dedupe/` | Deduplication logic |
| `scoring/` | Relevance, quality, ad/spam risk, novelty, and final scoring |
| `digests/` | Digest composition and retrieval |
| `feedback/` | Feedback handling and preference updates |
| `retention/` | Content expiry and cleanup logic |
| `db/` | SQLite repository (better-sqlite3) |

## Safety Guarantees

The Reddit integration does **not**:

- scrape Reddit HTML
- create posts or comments
- vote, subscribe, send messages, or perform moderation actions
- delete Reddit content

Only read-only access is supported through the `reddit/read-only-reddit-client.ts` module.

## Testing

```bash
pnpm test           # all tests (unit + integration)
pnpm test:unit      # unit tests only
pnpm test:integration  # integration tests only
```

Test files are distributed across module directories alongside their source files. Live Reddit OAuth smoke test requires `RUN_REDDIT_LIVE_SMOKE=1` and real credentials. Normal CI must not require Reddit credentials — the smoke test is skipped unless all are true:

- `RUN_REDDIT_LIVE_SMOKE=1`
- Real `REDDIT_CLIENT_ID`, `REDDIT_USER_AGENT`, `REDDIT_ALLOWED_SUBREDDITS`
- For script mode: real `REDDIT_CLIENT_SECRET`; for installed mode: real `REDDIT_REDIRECT_URI`

## Troubleshooting

### Reddit access not working (disabled mode)

Verify `REDDIT_ACCESS_MODE=oauth` is set in `.env`. In `disabled` mode, all live Reddit fetches will fail with an explicit error.

### OAuth token failures

Check that:
- `REDDIT_CLIENT_ID` and `REDDIT_APP_TYPE` match your Reddit app configuration
- For script mode, `REDDIT_CLIENT_SECRET` is correct
- The subreddit allowlist (`REDDIT_ALLOWED_SUBREDDITS`) includes the subreddits you want to monitor

### SQLite database issues

Ensure the directory for `DATABASE_URL` exists and is writable. Default is `file:./hermes-reddit-reader.db`.
