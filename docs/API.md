# API Documentation

## Overview

The OpenCode → Anthropic Bridge exposes an Anthropic-compatible API that can be used with Claude Code CLI and other Anthropic API clients.

## Base URL

```
http://localhost:3456
```

## Authentication

All API requests (except health check) require authentication using a Bearer token:

```bash
curl -H "Authorization: Bearer your-bridge-auth-token" \
  http://localhost:3456/v1/models
```

## Endpoints

### Health Check

Check if the bridge server is running.

```http
GET /
```

**Response:**

```json
{
  "status": "healthy",
  "bridge": "opencode → anthropic",
  "model": "opencode/minimax-m2.5-free",
  "sessions": 5
}
```

### List Models

Get a list of available models (for Claude Code compatibility).

```http
GET /v1/models
```

**Response:**

```json
{
  "data": [
    {
      "id": "claude-opus-4-5",
      "object": "model",
      "created": 1700000000,
      "owned_by": "opencode-bridge"
    }
  ]
}
```

### Create Message

Send a message and get a response from the AI model.

```http
POST /v1/messages
Content-Type: application/json
Authorization: Bearer your-bridge-auth-token
```

**Request Body:**

```json
{
  "model": "claude-3-5-sonnet-20241022",
  "messages": [
    {
      "role": "user",
      "content": "Hello, how are you?"
    }
  ],
  "system": "You are a helpful assistant.",
  "stream": false,
  "max_tokens": 4096
}
```

**Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `model` | string | No | Model ID (mapped to free model) |
| `messages` | array | Yes | Array of message objects |
| `messages[].role` | string | Yes | `user` or `assistant` |
| `messages[].content` | string/array | Yes | Message content |
| `system` | string | No | System prompt |
| `stream` | boolean | No | Enable streaming (default: false) |
| `max_tokens` | integer | No | Maximum tokens in response |

**Non-Streaming Response:**

```json
{
  "id": "msg_1234567890",
  "type": "message",
  "role": "assistant",
  "content": [
    {
      "type": "text",
      "text": "Hello! I'm doing well, thank you for asking. How can I help you today?"
    }
  ],
  "model": "claude-3-5-sonnet-20241022",
  "stop_reason": "end_turn",
  "stop_sequence": null,
  "usage": {
    "input_tokens": 15,
    "output_tokens": 20
  }
}
```

**Streaming Response:**

When `stream: true`, the response uses Server-Sent Events (SSE):

```
event: message_start
data: {"type":"message_start","message":{"id":"msg_123","type":"message","role":"assistant","content":[],"model":"claude-3-5-sonnet-20241022"}}

event: content_block_start
data: {"type":"content_block_start","index":0,"content_block":{"type":"text","text":""}}

event: content_block_delta
data: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"Hello!"}}

event: content_block_delta
data: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":" I'm doing well"}}

event: content_block_stop
data: {"type":"content_block_stop","index":0}

event: message_delta
data: {"type":"message_delta","delta":{"stop_reason":"end_turn"},"usage":{"output_tokens":20}}

event: message_stop
data: {"type":"message_stop"}
```

## Error Responses

### 401 Unauthorized

```json
{
  "error": "Unauthorized",
  "message": "Missing or invalid Authorization header"
}
```

### 413 Request Too Large

```json
{
  "error": "Request too large"
}
```

### 429 Rate Limit Exceeded

```json
{
  "error": "Rate limit exceeded"
}
```

### 500 Internal Server Error

```json
{
  "type": "error",
  "error": {
    "type": "api_error",
    "message": "An error occurred processing your request"
  }
}
```

## Session Management

The bridge maintains conversation context through sessions. Pass a `x-session-id` header to maintain context across requests:

```bash
curl -X POST http://localhost:3456/v1/messages \
  -H "Authorization: Bearer your-token" \
  -H "x-session-id: my-conversation-123" \
  -H "Content-Type: application/json" \
  -d '{
    "messages": [{"role": "user", "content": "Remember my name is John"}]
  }'

# Later, use the same session ID to continue the conversation
curl -X POST http://localhost:3456/v1/messages \
  -H "Authorization: Bearer your-token" \
  -H "x-session-id: my-conversation-123" \
  -H "Content-Type: application/json" \
  -d '{
    "messages": [{"role": "user", "content": "What is my name?"}]
  }'
```

## Rate Limiting

The bridge implements rate limiting of 100 requests per minute per session. When the limit is exceeded, requests receive a 429 status code.

## CORS

The bridge supports Cross-Origin Resource Sharing (CORS) for browser-based clients. Configure allowed origins using the `ALLOWED_ORIGINS` environment variable.
