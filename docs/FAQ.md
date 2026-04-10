# Frequently Asked Questions

## General Questions

### What is the OpenCode → Anthropic Bridge?

The bridge is a secure proxy server that allows Claude Code CLI to use OpenCode's free AI models by exposing an Anthropic-compatible API.

### Is it free to use?

Yes! The bridge itself is open-source and free. You just need a free OpenCode Zen API key to use it.

### Do I need to pay for Claude Code?

Claude Code CLI requires an Anthropic API key with credits. The bridge allows you to use OpenCode's free models instead.

## Setup Questions

### How do I get an OpenCode API key?

1. Visit [opencode.ai/zen](https://opencode.ai/zen)
2. Create a free account
3. Generate an API key from your dashboard

### What is the BRIDGE_AUTH_TOKEN?

This is a secret token you create to secure your bridge server. It can be any string, but we recommend using a cryptographically secure random value:

```bash
openssl rand -hex 32
```

### Can I run the bridge on a different port?

Yes! Set the `PORT` environment variable:

```bash
PORT=8080 npm start
```

## Usage Questions

### How do I use the bridge with Claude Code?

```bash
ANTHROPIC_BASE_URL=http://localhost:3456 \
ANTHROPIC_AUTH_TOKEN=your-bridge-token \
claude
```

### Can I use the bridge with other Anthropic API clients?

Yes! Any client that supports custom base URLs and auth tokens should work.

### Does the bridge support streaming?

Yes! Full Server-Sent Events (SSE) streaming is supported for real-time responses.

### How does session management work?

The bridge maintains conversation context through sessions. Pass a `x-session-id` header to maintain context:

```bash
curl -H "x-session-id: my-session" http://localhost:3456/v1/messages
```

## Security Questions

### Is the bridge secure?

The bridge includes several security features:
- Bearer token authentication
- Rate limiting (100 req/min per session)
- Input/output sanitization
- Security headers (CSP, HSTS, etc.)
- CORS origin allowlist

### Should I use HTTPS?

Yes! Always use HTTPS in production. Use a reverse proxy like Nginx or Caddy.

### Can I restrict CORS origins?

Yes! Set the `ALLOWED_ORIGINS` environment variable:

```bash
ALLOWED_ORIGINS=https://yourdomain.com,https://app.yourdomain.com npm start
```

## Troubleshooting

### "FATAL: OPENCODE_API_KEY environment variable is required"

Set the `OPENCODE_API_KEY` environment variable:

```bash
export OPENCODE_API_KEY=sk-xxx
```

### "Unauthorized" error

Make sure you're using the correct `BRIDGE_AUTH_TOKEN`:

```bash
curl -H "Authorization: Bearer your-token" http://localhost:3456/v1/models
```

### "Rate limit exceeded" error

The bridge limits requests to 100 per minute per session. Wait a minute before making more requests.

### The bridge isn't responding

Check if the server is running:

```bash
curl http://localhost:3456/
```

View logs:

```bash
# Docker
docker logs opencode-bridge

# Local
npm start
```

## Deployment Questions

### Can I deploy to the cloud?

Yes! The bridge can be deployed to:
- Railway
- Render
- Fly.io
- AWS ECS
- Google Cloud Run
- Azure Container Instances

See [DEPLOYMENT.md](DEPLOYMENT.md) for detailed instructions.

### Can I use Docker?

Yes! Docker and docker-compose configurations are included:

```bash
docker-compose up -d
```

### How do I update the bridge?

```bash
# Pull latest changes
git pull origin main

# Update dependencies
npm install

# Restart the server
npm start
```

## Contributing Questions

### How can I contribute?

See [CONTRIBUTING.md](../CONTRIBUTING.md) for guidelines.

### Where can I report bugs?

Open an issue on GitHub: https://github.com/yourusername/opencode-anthropic-bridge/issues

### Can I suggest new features?

Yes! Open a GitHub issue with the "enhancement" label.

## Model Questions

### Which AI models are used?

All requests are routed to OpenCode's free `minimax-m2.5-free` model.

### Can I use different models?

Currently, the bridge maps all Claude model requests to the free MiniMax model. Support for multiple models may be added in the future.

### What are the rate limits?

- Bridge: 100 requests/minute per session
- OpenCode: Check their documentation for current limits

## Still Have Questions?

- Read the [API Documentation](API.md)
- Check the [Deployment Guide](DEPLOYMENT.md)
- Open a GitHub issue
- Join our discussions
