# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

OpenCode → Anthropic Bridge is a Node.js proxy that enables Claude Code CLI to use OpenCode's free AI models through an Anthropic-compatible API. It wraps the `@opencode-ai/sdk` and exposes an OpenAI-compatible endpoint.

## Common Commands

```bash
# Start the server
npm start
# or: node bridge.mjs

# Run with hot reload
npm run dev

# Run tests
npm test

# Run tests with coverage
npm run test:coverage

# Lint code
npm run lint

# Format code
npm run format

# Docker
docker build -t opencode-anthropic-bridge .
docker run -p 3456:3456 --env-file .env opencode-anthropic-bridge
docker-compose up -d
```

## Environment Variables

Required:

- `OPENCODE_API_KEY` - Your OpenCode Zen API key
- `BRIDGE_AUTH_TOKEN` - Authentication token for the bridge

Optional:

- `PORT` - Server port (default: 3456)
- `HOST` - Bind address (default: 127.0.0.1)
- `DASHBOARD_ENABLED` - Enable web dashboard (default: true)
- `SWAGGER_ENABLED` - Enable Swagger UI (default: true)
- `ALLOWED_ORIGINS` - Comma-separated CORS origins

## Architecture

The entire server is in `bridge.mjs` (~1260 lines). Key components:

1. **OpenCode Client** - Uses `@opencode-ai/sdk` to connect to OpenCode's session-based API
2. **Session Pool** - Reuses OpenCode sessions per conversation (`x-session-id` header) to preserve context
3. **Model Mapping** - All Claude model names map to the free `minimax-m2.5-free` model
4. **Analytics** - In-memory tracking of requests, tokens, sessions, errors
5. **Rate Limiting** - 100 requests/minute per session
6. **Security** - Bearer token auth, input sanitization, security headers

### Endpoints

- `GET /` - Web dashboard
- `GET /health` - Health check
- `GET /docs` - Swagger UI
- `GET /api/openapi.json` - OpenAPI spec
- `GET /v1/models` - List available models
- `POST /v1/messages` - Send messages (supports streaming via SSE)
- `GET /api/analytics` - Usage stats (auth required)
- `GET /api/sessions` - Active sessions (auth required)

### Request Flow

1. Request arrives with Bearer token
2. Session key derived from `x-session-id` header
3. Rate limit checked
4. OpenCode session created/reused
5. Messages converted to prompt text and sent to OpenCode
6. Response converted to Anthropic format and returned

## Testing

Tests use Jest with experimental VM modules. Key test file: `tests/bridge.test.mjs`

```bash
# Run single test file
npm test -- tests/bridge.test.mjs
```

## Usage with Claude Code

```bash
export OPENCODE_API_KEY=sk-xxx
export BRIDGE_AUTH_TOKEN=secret
export ANTHROPIC_BASE_URL=http://localhost:3456
export ANTHROPIC_AUTH_TOKEN=secret
claude
```
