/**
 * OpenCode → Anthropic API Bridge (Enterprise Edition)
 * 
 * Flow: Claude Code CLI → [this bridge] → OpenCode SDK → free models
 * 
 * Features:
 * - Secure authentication with Bearer tokens
 * - Rate limiting and session management
 * - Real-time dashboard with analytics
 * - Swagger UI API documentation
 * - Token usage tracking
 * - Full OpenCode API integration
 * 
 * Usage:
 *   OPENCODE_API_KEY=sk-xxx BRIDGE_AUTH_TOKEN=secret node bridge.mjs
 * 
 * Then run Claude Code:
 *   ANTHROPIC_BASE_URL=http://localhost:3456 ANTHROPIC_AUTH_TOKEN=secret claude
 */

import http from 'http';
import { createOpencode } from '@opencode-ai/sdk';
import { readFileSync, existsSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';


const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);


// ─── CONFIG ────────────────────────────────────────────────────────────────

const PORT = parseInt(process.env.PORT || '3456', 10);
const HOST = process.env.HOST || '127.0.0.1';
const DASHBOARD_ENABLED = process.env.DASHBOARD_ENABLED !== 'false';
const SWAGGER_ENABLED = process.env.SWAGGER_ENABLED !== 'false';

// OpenCode Zen API key - REQUIRED via environment variable
const OPENCODE_API_KEY = process.env.OPENCODE_API_KEY;
if (!OPENCODE_API_KEY) {
  console.error('FATAL: OPENCODE_API_KEY environment variable is required');
  console.error('Get your API key at: https://opencode.ai/zen');
  process.exit(1);
}

// Bridge authentication token - REQUIRED via environment variable
const BRIDGE_AUTH_TOKEN = process.env.BRIDGE_AUTH_TOKEN;
if (!BRIDGE_AUTH_TOKEN) {
  console.error('FATAL: BRIDGE_AUTH_TOKEN environment variable is required');
  process.exit(1);
}

const FREE_PROVIDER_ID = 'opencode';
const FREE_MODEL_ID    = 'minimax-m2.5-free';

// Map Claude model names → keep same free model regardless of what CLI requests
const MODEL_MAP = {
  'claude-opus-4-5':              FREE_MODEL_ID,
  'claude-sonnet-4-5':            FREE_MODEL_ID,
  'claude-haiku-4-5':             FREE_MODEL_ID,
  'claude-3-5-sonnet-20241022':   FREE_MODEL_ID,
  'claude-3-5-haiku-20241022':    FREE_MODEL_ID,
  'claude-3-opus-20240229':       FREE_MODEL_ID,
  'claude-3-sonnet-20240229':     FREE_MODEL_ID,
  'claude-3-haiku-20240307':      FREE_MODEL_ID,
};

// Allowed CORS origins
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || '').split(',').filter(Boolean);

// ─── ANALYTICS & METRICS ───────────────────────────────────────────────────

const analytics = {
  totalRequests: 0,
  totalTokens: { input: 0, output: 0 },
  sessions: new Map(),
  requestsByModel: new Map(),
  requestsByHour: new Map(),
  errors: [],
  startTime: Date.now()
};

function trackRequest(sessionKey, model, inputTokens, outputTokens, error = null) {
  analytics.totalRequests++;
  analytics.totalTokens.input += inputTokens;
  analytics.totalTokens.output += outputTokens;
  
  // Track by model
  const modelCount = analytics.requestsByModel.get(model) || 0;
  analytics.requestsByModel.set(model, modelCount + 1);
  
  // Track by hour
  const hour = new Date().toISOString().slice(0, 13);
  const hourCount = analytics.requestsByHour.get(hour) || 0;
  analytics.requestsByHour.set(hour, hourCount + 1);
  
  // Track session
  if (!analytics.sessions.has(sessionKey)) {
    analytics.sessions.set(sessionKey, {
      requests: 0,
      tokens: { input: 0, output: 0 },
      firstSeen: Date.now(),
      lastSeen: Date.now()
    });
  }
  const session = analytics.sessions.get(sessionKey);
  session.requests++;
  session.tokens.input += inputTokens;
  session.tokens.output += outputTokens;
  session.lastSeen = Date.now();
  
  // Track errors
  if (error) {
    analytics.errors.push({
      timestamp: Date.now(),
      sessionKey,
      model,
      error: error.message || error
    });
    // Keep only last 100 errors
    if (analytics.errors.length > 100) {
      analytics.errors.shift();
    }
  }
}

function getAnalytics() {
  const now = Date.now();
  const uptime = now - analytics.startTime;
  
  return {
    uptime,
    uptimeFormatted: formatUptime(uptime),
    totalRequests: analytics.totalRequests,
    totalTokens: analytics.totalTokens,
    activeSessions: analytics.sessions.size,
    requestsByModel: Object.fromEntries(analytics.requestsByModel),
    requestsByHour: Object.fromEntries(analytics.requestsByHour),
    recentErrors: analytics.errors.slice(-10),
    sessions: Array.from(analytics.sessions.entries()).map(([key, data]) => ({
      key: key.slice(0, 8) + '...',
      requests: data.requests,
      tokens: data.tokens,
      lastSeen: new Date(data.lastSeen).toISOString()
    }))
  };
}

function formatUptime(ms) {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  
  if (days > 0) return `${days}d ${hours % 24}h ${minutes % 60}m`;
  if (hours > 0) return `${hours}h ${minutes % 60}m ${seconds % 60}s`;
  if (minutes > 0) return `${minutes}m ${seconds % 60}s`;
  return `${seconds}s`;
}

// ─── RATE LIMITING ────────────────────────────────────────────────────────

const requestCounts = new Map();
const RATE_LIMIT_WINDOW = 60000; // 1 minute
const RATE_LIMIT_MAX = 100; // requests per window

function checkRateLimit(sessionKey) {
  const now = Date.now();
  const key = `rate:${sessionKey}`;
  
  if (!requestCounts.has(key)) {
    requestCounts.set(key, { count: 1, reset: now + RATE_LIMIT_WINDOW });
    return { allowed: true, remaining: RATE_LIMIT_MAX - 1, reset: now + RATE_LIMIT_WINDOW };
  }
  
  const data = requestCounts.get(key);
  if (now > data.reset) {
    requestCounts.set(key, { count: 1, reset: now + RATE_LIMIT_WINDOW });
    return { allowed: true, remaining: RATE_LIMIT_MAX - 1, reset: now + RATE_LIMIT_WINDOW };
  }
  
  if (data.count >= RATE_LIMIT_MAX) {
    return { allowed: false, remaining: 0, reset: data.reset };
  }
  
  data.count++;
  return { allowed: true, remaining: RATE_LIMIT_MAX - data.count, reset: data.reset };
}

// ─── SECURITY HELPERS ─────────────────────────────────────────────────────

function sanitizeInput(text) {
  if (typeof text !== 'string') return '';
  return text
    .replace(/^<system>/gi, '<_system>')
    .replace(/^<\/system>/gi, '</_system>')
    // eslint-disable-next-line no-control-regex
    .replace(/\x00/g, '')
    .slice(0, 100000);
}

function sanitizeOutput(text) {
  if (typeof text !== 'string') return '';
  return text.slice(0, 500000);
}

function deriveSessionKey(headerValue) {
  if (!headerValue || typeof headerValue !== 'string') {
    return 'default';
  }
  const sanitized = headerValue.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  return sanitized || 'default';
}

function validateAuth(req) {
  const authHeader = req.headers['authorization'];
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new Error('Missing or invalid Authorization header');
  }
  const token = authHeader.slice(7);
  if (token !== BRIDGE_AUTH_TOKEN) {
    throw new Error('Invalid auth token');
  }
}

function getCorsOrigin(req) {
  const origin = req.headers['origin'];
  if (!origin) return '*';
  if (ALLOWED_ORIGINS.length > 0) {
    return ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  }
  return '*';
}

function addSecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  res.setHeader('Content-Security-Policy', 'default-src \'self\'');
}

// ─── OPENCODE CLIENT SETUP ─────────────────────────────────────────────────

console.log('🚀 Starting OpenCode server...');

const { client, server: ocServer } = await createOpencode({
  config: {
    provider: {
      opencode: {
        options: { apiKey: OPENCODE_API_KEY }
      }
    }
  }
});

console.log(`✅ OpenCode server ready at: ${ocServer.url}`);

// Session pool — reuse sessions per conversation to preserve context
const sessions = new Map();

async function getOrCreateSession(sessionKey) {
  if (sessions.has(sessionKey)) return sessions.get(sessionKey);
  const s = await client.session.create({ body: { title: `bridge-${sessionKey}` } });
  const id = s.data.id;
  sessions.set(sessionKey, id);
  console.log(`📝 New session: ${id} (key: ${sessionKey})`);
  return id;
}

// ─── FORMAT CONVERTERS ─────────────────────────────────────────────────────

function messagesToText(messages, system) {
  const lines = [];
  if (system) lines.push(`<system>\n${sanitizeInput(system)}\n</system>\n`);
  for (const msg of messages) {
    const role = msg.role === 'assistant' ? 'Assistant' : 'Human';
    const content = Array.isArray(msg.content)
      ? msg.content.filter(c => c.type === 'text').map(c => sanitizeInput(c.text)).join('\n')
      : sanitizeInput(msg.content ?? '');
    lines.push(`${role}: ${content}`);
  }
  return lines.join('\n\n');
}

function* buildSSEEvents(messageId, model, parts) {
  yield {
    type: 'message_start',
    message: {
      id: messageId,
      type: 'message',
      role: 'assistant',
      content: [],
      model,
      stop_reason: null,
      stop_sequence: null,
      usage: { input_tokens: 0, output_tokens: 0 }
    }
  };

  yield { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } };
  yield { type: 'ping' };

  let totalText = '';
  for (const part of parts) {
    if (part.type === 'text' && part.text) {
      totalText += sanitizeOutput(part.text);
      yield {
        type: 'content_block_delta',
        index: 0,
        delta: { type: 'text_delta', text: part.text }
      };
    }
  }

  yield { type: 'content_block_stop', index: 0 };

  yield {
    type: 'message_delta',
    delta: { stop_reason: 'end_turn', stop_sequence: null },
    usage: { output_tokens: Math.ceil(totalText.length / 4) }
  };

  yield { type: 'message_stop' };
}

function buildResponse(messageId, model, parts) {
  const text = parts
    .filter(p => p.type === 'text')
    .map(p => sanitizeOutput(p.text))
    .join('');

  return {
    id: messageId,
    type: 'message',
    role: 'assistant',
    content: [{ type: 'text', text }],
    model,
    stop_reason: 'end_turn',
    stop_sequence: null,
    usage: {
      input_tokens: 0,
      output_tokens: Math.ceil(text.length / 4)
    }
  };
}

// ─── SWAGGER UI & OPENAPI SPEC ─────────────────────────────────────────────

const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'OpenCode → Anthropic Bridge API',
    description: 'A secure bridge enabling Claude Code CLI to use OpenCode\'s free AI models through an Anthropic-compatible API.',
    version: '1.0.0',
    contact: {
      name: 'OpenCode Bridge',
      url: 'https://github.com/yourusername/opencode-anthropic-bridge'
    },
    license: {
      name: 'MIT',
      url: 'https://opensource.org/licenses/MIT'
    }
  },
  servers: [
    { url: '/', description: 'Current server' }
  ],
  tags: [
    { name: 'Health', description: 'Health and status endpoints' },
    { name: 'Models', description: 'Available AI models' },
    { name: 'Messages', description: 'Message creation and streaming' },
    { name: 'Analytics', description: 'Usage analytics and metrics' },
    { name: 'Sessions', description: 'Session management' }
  ],
  paths: {
    '/': {
      get: {
        tags: ['Health'],
        summary: 'Health check',
        description: 'Check if the bridge server is running and get basic status information.',
        responses: {
          '200': {
            description: 'Server is healthy',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    status: { type: 'string', example: 'healthy' },
                    bridge: { type: 'string', example: 'opencode → anthropic' },
                    model: { type: 'string', example: 'opencode/minimax-m2.5-free' },
                    sessions: { type: 'integer', example: 5 },
                    uptime: { type: 'string', example: '2h 34m' },
                    version: { type: 'string', example: '1.0.0' }
                  }
                }
              }
            }
          }
        }
      }
    },
    '/v1/models': {
      get: {
        tags: ['Models'],
        summary: 'List available models',
        description: 'Get a list of available AI models (for Claude Code compatibility).',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': {
            description: 'List of models',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    data: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          id: { type: 'string' },
                          object: { type: 'string', example: 'model' },
                          created: { type: 'integer' },
                          owned_by: { type: 'string' }
                        }
                      }
                    }
                  }
                }
              }
            }
          },
          '401': { description: 'Unauthorized' }
        }
      }
    },
    '/v1/messages': {
      post: {
        tags: ['Messages'],
        summary: 'Create a message',
        description: 'Send a message to the AI model and get a response. Supports streaming.',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['messages'],
                properties: {
                  model: { 
                    type: 'string', 
                    description: 'Model ID (mapped to free model)',
                    example: 'claude-3-5-sonnet-20241022'
                  },
                  messages: {
                    type: 'array',
                    description: 'Array of message objects',
                    items: {
                      type: 'object',
                      properties: {
                        role: { 
                          type: 'string', 
                          enum: ['user', 'assistant'],
                          description: 'Message role'
                        },
                        content: {
                          oneOf: [
                            { type: 'string' },
                            {
                              type: 'array',
                              items: {
                                type: 'object',
                                properties: {
                                  type: { type: 'string', example: 'text' },
                                  text: { type: 'string' }
                                }
                              }
                            }
                          ]
                        }
                      }
                    }
                  },
                  system: { 
                    type: 'string', 
                    description: 'System prompt' 
                  },
                  stream: { 
                    type: 'boolean', 
                    default: false,
                    description: 'Enable streaming response'
                  },
                  max_tokens: { 
                    type: 'integer',
                    description: 'Maximum tokens in response'
                  }
                }
              }
            }
          }
        },
        responses: {
          '200': {
            description: 'Successful response',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    type: { type: 'string', example: 'message' },
                    role: { type: 'string', example: 'assistant' },
                    content: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          type: { type: 'string', example: 'text' },
                          text: { type: 'string' }
                        }
                      }
                    },
                    model: { type: 'string' },
                    stop_reason: { type: 'string' },
                    usage: {
                      type: 'object',
                      properties: {
                        input_tokens: { type: 'integer' },
                        output_tokens: { type: 'integer' }
                      }
                    }
                  }
                }
              },
              'text/event-stream': {
                schema: {
                  type: 'string',
                  description: 'Server-Sent Events stream'
                }
              }
            }
          },
          '401': { description: 'Unauthorized' },
          '413': { description: 'Request too large' },
          '429': { description: 'Rate limit exceeded' },
          '500': { description: 'Internal server error' }
        }
      }
    },
    '/api/analytics': {
      get: {
        tags: ['Analytics'],
        summary: 'Get usage analytics',
        description: 'Get detailed usage statistics and metrics.',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': {
            description: 'Analytics data',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    uptime: { type: 'integer' },
                    totalRequests: { type: 'integer' },
                    totalTokens: {
                      type: 'object',
                      properties: {
                        input: { type: 'integer' },
                        output: { type: 'integer' }
                      }
                    },
                    activeSessions: { type: 'integer' },
                    requestsByModel: { type: 'object' },
                    requestsByHour: { type: 'object' }
                  }
                }
              }
            }
          }
        }
      }
    },
    '/api/sessions': {
      get: {
        tags: ['Sessions'],
        summary: 'List active sessions',
        description: 'Get information about active conversation sessions.',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': {
            description: 'List of sessions',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    sessions: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          key: { type: 'string' },
                          requests: { type: 'integer' },
                          tokens: {
                            type: 'object',
                            properties: {
                              input: { type: 'integer' },
                              output: { type: 'integer' }
                            }
                          },
                          lastSeen: { type: 'string', format: 'date-time' }
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  },
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'token',
        description: 'Enter your BRIDGE_AUTH_TOKEN'
      }
    }
  }
};

const swaggerUIHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>OpenCode Bridge API - Swagger UI</title>
  <link rel="stylesheet" type="text/css" href="https://unpkg.com/swagger-ui-dist@5.9.0/swagger-ui.css" />
  <link rel="icon" type="image/png" href="/assets/logo.png" />
  <style>
    html { box-sizing: border-box; overflow: -moz-scrollbars-vertical; overflow-y: scroll; }
    *, *:before, *:after { box-sizing: inherit; }
    body { margin: 0; background: #fafafa; }
    .topbar { display: none; }
  </style>
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5.9.0/swagger-ui-bundle.js"></script>
  <script src="https://unpkg.com/swagger-ui-dist@5.9.0/swagger-ui-standalone-preset.js"></script>
  <script>
    window.onload = function() {
      window.ui = SwaggerUIBundle({
        url: '/api/openapi.json',
        dom_id: '#swagger-ui',
        deepLinking: true,
        presets: [SwaggerUIBundle.presets.apis, SwaggerUIStandalonePreset],
        plugins: [SwaggerUIBundle.plugins.DownloadUrl],
        layout: "StandaloneLayout"
      });
    };
  </script>
</body>
</html>`;

// ─── DASHBOARD HTML ────────────────────────────────────────────────────────

const dashboardHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>OpenCode Bridge Dashboard</title>
  <link rel="icon" type="image/png" href="/assets/logo.png" />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
      background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%);
      min-height: 100vh;
      color: #e2e8f0;
    }
    .header {
      background: rgba(15, 23, 42, 0.8);
      backdrop-filter: blur(10px);
      border-bottom: 1px solid rgba(148, 163, 184, 0.1);
      padding: 1rem 2rem;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .logo {
      display: flex;
      align-items: center;
      gap: 0.75rem;
    }
    .logo img { height: 40px; }
    .logo h1 { font-size: 1.5rem; font-weight: 700; background: linear-gradient(135deg, #3b82f6, #8b5cf6); -webkit-background-clip: text; -webkit-text-fill-color: transparent; }
    .nav { display: flex; gap: 1rem; }
    .nav a {
      color: #94a3b8;
      text-decoration: none;
      padding: 0.5rem 1rem;
      border-radius: 0.5rem;
      transition: all 0.2s;
    }
    .nav a:hover { color: #e2e8f0; background: rgba(148, 163, 184, 0.1); }
    .container { max-width: 1400px; margin: 0 auto; padding: 2rem; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 1.5rem; margin-bottom: 2rem; }
    .card {
      background: rgba(30, 41, 59, 0.6);
      backdrop-filter: blur(10px);
      border: 1px solid rgba(148, 163, 184, 0.1);
      border-radius: 1rem;
      padding: 1.5rem;
      transition: transform 0.2s, box-shadow 0.2s;
    }
    .card:hover { transform: translateY(-2px); box-shadow: 0 10px 40px rgba(0, 0, 0, 0.3); }
    .card-header { display: flex; align-items: center; gap: 0.75rem; margin-bottom: 1rem; }
    .card-icon { font-size: 1.5rem; }
    .card-title { font-size: 0.875rem; font-weight: 500; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.05em; }
    .card-value { font-size: 2.5rem; font-weight: 700; color: #f8fafc; }
    .card-subtitle { font-size: 0.875rem; color: #64748b; margin-top: 0.25rem; }
    .status-badge {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.375rem 0.875rem;
      border-radius: 9999px;
      font-size: 0.875rem;
      font-weight: 500;
    }
    .status-online { background: rgba(34, 197, 94, 0.2); color: #4ade80; }
    .status-offline { background: rgba(239, 68, 68, 0.2); color: #f87171; }
    .pulse { width: 8px; height: 8px; background: #4ade80; border-radius: 50%; animation: pulse 2s infinite; }
    @keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.5; } }
    .section { margin-bottom: 2rem; }
    .section-title { font-size: 1.25rem; font-weight: 600; margin-bottom: 1rem; display: flex; align-items: center; gap: 0.5rem; }
    table { width: 100%; border-collapse: collapse; }
    th, td { padding: 0.875rem 1rem; text-align: left; }
    th { font-size: 0.75rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; color: #94a3b8; background: rgba(15, 23, 42, 0.5); }
    td { border-bottom: 1px solid rgba(148, 163, 184, 0.1); }
    tr:hover td { background: rgba(148, 163, 184, 0.05); }
    .token-bar { display: flex; height: 8px; border-radius: 4px; overflow: hidden; margin-top: 0.5rem; }
    .token-input { background: #3b82f6; }
    .token-output { background: #8b5cf6; }
    .chart-container { height: 200px; background: rgba(15, 23, 42, 0.3); border-radius: 0.5rem; padding: 1rem; }
    .footer { text-align: center; padding: 2rem; color: #64748b; font-size: 0.875rem; border-top: 1px solid rgba(148, 163, 184, 0.1); margin-top: 2rem; }
    .footer a { color: #3b82f6; text-decoration: none; }
    .footer a:hover { text-decoration: underline; }
    @media (max-width: 768px) {
      .header { flex-direction: column; gap: 1rem; padding: 1rem; }
      .container { padding: 1rem; }
      .grid { grid-template-columns: 1fr; }
    }
  </style>
</head>
<body>
  <header class="header">
    <div class="logo">
      <img src="/assets/logo.png" alt="OpenCode Bridge">
      <h1>OpenCode Bridge</h1>
    </div>
    <nav class="nav">
      <a href="/">Dashboard</a>
      <a href="/docs">API Docs</a>
      <a href="https://github.com/yourusername/opencode-anthropic-bridge" target="_blank">GitHub</a>
    </nav>
  </header>
  
  <main class="container">
    <div class="grid">
      <div class="card">
        <div class="card-header">
          <span class="card-icon">🟢</span>
          <span class="card-title">Status</span>
        </div>
        <div class="status-badge status-online">
          <span class="pulse"></span>
          Online
        </div>
        <div class="card-subtitle" id="uptime">Uptime: calculating...</div>
      </div>
      
      <div class="card">
        <div class="card-header">
          <span class="card-icon">📊</span>
          <span class="card-title">Total Requests</span>
        </div>
        <div class="card-value" id="totalRequests">0</div>
        <div class="card-subtitle">All-time API calls</div>
      </div>
      
      <div class="card">
        <div class="card-header">
          <span class="card-icon">💬</span>
          <span class="card-title">Active Sessions</span>
        </div>
        <div class="card-value" id="activeSessions">0</div>
        <div class="card-subtitle">Conversations in progress</div>
      </div>
      
      <div class="card">
        <div class="card-header">
          <span class="card-icon">🔤</span>
          <span class="card-title">Tokens Used</span>
        </div>
        <div class="card-value" id="totalTokens">0</div>
        <div class="token-bar">
          <div class="token-input" id="inputBar" style="width: 50%"></div>
          <div class="token-output" id="outputBar" style="width: 50%"></div>
        </div>
        <div class="card-subtitle">
          <span style="color: #3b82f6">Input: <span id="inputTokens">0</span></span> | 
          <span style="color: #8b5cf6">Output: <span id="outputTokens">0</span></span>
        </div>
      </div>
    </div>
    
    <div class="section">
      <h2 class="section-title">📈 Request History (Last 24 Hours)</h2>
      <div class="chart-container" id="chart">
        <canvas id="requestChart"></canvas>
      </div>
    </div>
    
    <div class="section">
      <h2 class="section-title">👥 Active Sessions</h2>
      <table>
        <thead>
          <tr>
            <th>Session ID</th>
            <th>Requests</th>
            <th>Input Tokens</th>
            <th>Output Tokens</th>
            <th>Last Activity</th>
          </tr>
        </thead>
        <tbody id="sessionsTable">
          <tr><td colspan="5" style="text-align: center; color: #64748b;">No active sessions</td></tr>
        </tbody>
      </table>
    </div>
    
    <div class="section">
      <h2 class="section-title">🤖 Models Used</h2>
      <table>
        <thead>
          <tr>
            <th>Model</th>
            <th>Requests</th>
            <th>Percentage</th>
          </tr>
        </thead>
        <tbody id="modelsTable">
          <tr><td colspan="3" style="text-align: center; color: #64748b;">No data available</td></tr>
        </tbody>
      </table>
    </div>
  </main>
  
  <footer class="footer">
    <p>OpenCode → Anthropic Bridge v1.0.0 | <a href="https://github.com/yourusername/opencode-anthropic-bridge">GitHub</a> | MIT License</p>
  </footer>
  
  <script>
    async function fetchAnalytics() {
      try {
        const response = await fetch('/api/analytics');
        const data = await response.json();
        
        document.getElementById('uptime').textContent = 'Uptime: ' + data.uptimeFormatted;
        document.getElementById('totalRequests').textContent = data.totalRequests.toLocaleString();
        document.getElementById('activeSessions').textContent = data.activeSessions.toLocaleString();
        document.getElementById('totalTokens').textContent = (data.totalTokens.input + data.totalTokens.output).toLocaleString();
        document.getElementById('inputTokens').textContent = data.totalTokens.input.toLocaleString();
        document.getElementById('outputTokens').textContent = data.totalTokens.output.toLocaleString();
        
        // Update token bar
        const total = data.totalTokens.input + data.totalTokens.output;
        if (total > 0) {
          document.getElementById('inputBar').style.width = (data.totalTokens.input / total * 100) + '%';
          document.getElementById('outputBar').style.width = (data.totalTokens.output / total * 100) + '%';
        }
        
        // Update sessions table
        const sessionsTable = document.getElementById('sessionsTable');
        if (data.sessions && data.sessions.length > 0) {
          sessionsTable.innerHTML = data.sessions.map(s => \`
            <tr>
              <td>\${s.key}</td>
              <td>\${s.requests.toLocaleString()}</td>
              <td>\${s.tokens.input.toLocaleString()}</td>
              <td>\${s.tokens.output.toLocaleString()}</td>
              <td>\${new Date(s.lastSeen).toLocaleString()}</td>
            </tr>
          \`).join('');
        }
        
        // Update models table
        const modelsTable = document.getElementById('modelsTable');
        const modelEntries = Object.entries(data.requestsByModel);
        if (modelEntries.length > 0) {
          const totalModelRequests = modelEntries.reduce((a, b) => a + b[1], 0);
          modelsTable.innerHTML = modelEntries.map(([model, count]) => \`
            <tr>
              <td>\${model}</td>
              <td>\${count.toLocaleString()}</td>
              <td>\${(count / totalModelRequests * 100).toFixed(1)}%</td>
            </tr>
          \`).join('');
        }
        
        // Draw chart
        drawChart(data.requestsByHour);
      } catch (error) {
        console.error('Failed to fetch analytics:', error);
      }
    }
    
    function drawChart(hourlyData) {
      const canvas = document.getElementById('requestChart');
      if (!canvas) return;
      
      const ctx = canvas.getContext('2d');
      const entries = Object.entries(hourlyData).slice(-24);
      
      if (entries.length === 0) return;
      
      const max = Math.max(...entries.map(e => e[1]), 1);
      const width = canvas.width = canvas.offsetWidth;
      const height = canvas.height = canvas.offsetHeight;
      
      ctx.clearRect(0, 0, width, height);
      
      // Draw bars
      const barWidth = width / entries.length * 0.8;
      const gap = width / entries.length * 0.2;
      
      entries.forEach(([hour, count], i) => {
        const barHeight = (count / max) * (height - 30);
        const x = i * (barWidth + gap) + gap / 2;
        const y = height - barHeight - 20;
        
        // Gradient
        const gradient = ctx.createLinearGradient(0, y, 0, height - 20);
        gradient.addColorStop(0, '#3b82f6');
        gradient.addColorStop(1, '#8b5cf6');
        
        ctx.fillStyle = gradient;
        ctx.fillRect(x, y, barWidth, barHeight);
        
        // Label
        ctx.fillStyle = '#64748b';
        ctx.font = '10px Inter';
        ctx.textAlign = 'center';
        ctx.fillText(hour.slice(11, 13) + ':00', x + barWidth / 2, height - 5);
      });
    }
    
    // Initial load
    fetchAnalytics();
    
    // Refresh every 5 seconds
    setInterval(fetchAnalytics, 5000);
  </script>
</body>
</html>`;

// ─── HTTP SERVER ───────────────────────────────────────────────────────────

const MAX_REQUEST_SIZE = 1024 * 1024; // 1MB

const httpServer = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  addSecurityHeaders(res);
  res.setHeader('Access-Control-Allow-Origin', getCorsOrigin(req));
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, DELETE');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, x-api-key, anthropic-version, anthropic-beta, x-session-id');
  res.setHeader('Access-Control-Allow-Credentials', 'true');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }

  // ── Dashboard ─────────────────────────────────────────────────────────────
  if (DASHBOARD_ENABLED && url.pathname === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    return res.end(dashboardHtml);
  }

  // ── Swagger UI ────────────────────────────────────────────────────────────
  if (SWAGGER_ENABLED && url.pathname === '/docs') {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    return res.end(swaggerUIHtml);
  }

  // ── OpenAPI Spec ──────────────────────────────────────────────────────────
  if (url.pathname === '/api/openapi.json') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify(openApiSpec, null, 2));
  }

  // ── Assets (Logo) ─────────────────────────────────────────────────────────
  if (url.pathname.startsWith('/assets/')) {
    const assetPath = join(__dirname, url.pathname);
    if (existsSync(assetPath)) {
      const ext = assetPath.split('.').pop();
      const contentType = ext === 'png' ? 'image/png' : 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': contentType });
      return res.end(readFileSync(assetPath));
    }
    res.writeHead(404);
    return res.end('Not found');
  }

  // ── Health check ──────────────────────────────────────────────────────────
  if (req.method === 'GET' && url.pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({
      status: 'healthy',
      bridge: 'opencode → anthropic',
      model: `${FREE_PROVIDER_ID}/${FREE_MODEL_ID}`,
      sessions: sessions.size,
      uptime: formatUptime(Date.now() - analytics.startTime),
      version: '1.0.0'
    }));
  }

  // ── Analytics API ─────────────────────────────────────────────────────────
  if (req.method === 'GET' && url.pathname === '/api/analytics') {
    try {
      validateAuth(req);
    } catch (err) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: 'Unauthorized', message: err.message }));
    }
    
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify(getAnalytics()));
  }

  // ── Sessions API ──────────────────────────────────────────────────────────
  if (req.method === 'GET' && url.pathname === '/api/sessions') {
    try {
      validateAuth(req);
    } catch (err) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: 'Unauthorized', message: err.message }));
    }
    
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({
      sessions: Array.from(analytics.sessions.entries()).map(([key, data]) => ({
        key: key.slice(0, 8) + '...',
        requests: data.requests,
        tokens: data.tokens,
        firstSeen: new Date(data.firstSeen).toISOString(),
        lastSeen: new Date(data.lastSeen).toISOString()
      }))
    }));
  }

  // ── Models list (Claude Code calls this on startup) ───────────────────────
  if (req.method === 'GET' && url.pathname === '/v1/models') {
    try {
      validateAuth(req);
    } catch (err) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: 'Unauthorized', message: err.message }));
    }
    
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({
      data: Object.keys(MODEL_MAP).map(id => ({
        id,
        object: 'model',
        created: 1700000000,
        owned_by: 'opencode-bridge'
      }))
    }));
  }

  // ── Messages endpoint ─────────────────────────────────────────────────────
  if (req.method === 'POST' && url.pathname === '/v1/messages') {
    try {
      validateAuth(req);
    } catch (err) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: 'Unauthorized', message: err.message }));
    }

    // Parse request body with size limit
    let body = '';
    let size = 0;
    try {
      for await (const chunk of req) {
        size += chunk.length;
        if (size > MAX_REQUEST_SIZE) {
          res.writeHead(413, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ error: 'Request too large' }));
        }
        body += chunk;
      }
    } catch {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: 'Invalid request' }));
    }

    let payload;
    try {
      payload = JSON.parse(body);
    } catch {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: 'Invalid JSON' }));
    }

    const { messages = [], system, stream = false, model: reqModel } = payload;
    const messageId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
    const resolvedModel = reqModel || Object.keys(MODEL_MAP)[0];

    console.log(`\n📨 [${new Date().toISOString()}] ${reqModel} → ${FREE_PROVIDER_ID}/${FREE_MODEL_ID} | stream=${stream}`);

    const sessionKey = deriveSessionKey(req.headers['x-session-id']);

    // Check rate limit
    const rateLimit = checkRateLimit(sessionKey);
    if (!rateLimit.allowed) {
      trackRequest(sessionKey, resolvedModel, 0, 0, new Error('Rate limit exceeded'));
      res.writeHead(429, { 
        'Content-Type': 'application/json',
        'X-RateLimit-Limit': RATE_LIMIT_MAX,
        'X-RateLimit-Remaining': 0,
        'X-RateLimit-Reset': Math.ceil(rateLimit.reset / 1000)
      });
      return res.end(JSON.stringify({ 
        error: 'Rate limit exceeded',
        retry_after: Math.ceil((rateLimit.reset - Date.now()) / 1000)
      }));
    }

    // Get/create OpenCode session
    let sessionId;
    try {
      sessionId = await getOrCreateSession(sessionKey);
    } catch (err) {
      console.error('❌ Session error:', err.message);
      trackRequest(sessionKey, resolvedModel, 0, 0, err);
      res.writeHead(500, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({
        type: 'error',
        error: { type: 'session_error', message: 'Failed to create session' }
      }));
    }

    // Convert messages to prompt text
    const promptText = messagesToText(messages, system);
    const inputTokens = Math.ceil(promptText.length / 4);

    // Call OpenCode
    let parts = [];
    try {
      const result = await client.session.prompt({
        path: { id: sessionId },
        body: {
          model: { providerID: FREE_PROVIDER_ID, modelID: FREE_MODEL_ID },
          parts: [{ type: 'text', text: promptText }],
        },
      });
      parts = result.data?.parts ?? [];
      console.log(`✅ Got ${parts.filter(p => p.type === 'text').length} text part(s)`);
    } catch (err) {
      console.error('❌ OpenCode error:', err.message);
      trackRequest(sessionKey, resolvedModel, inputTokens, 0, err);
      res.writeHead(500, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({
        type: 'error',
        error: { type: 'api_error', message: 'An error occurred processing your request' }
      }));
    }

    // Calculate output tokens
    const outputText = parts.filter(p => p.type === 'text').map(p => p.text).join('');
    const outputTokens = Math.ceil(outputText.length / 4);

    // Track analytics
    trackRequest(sessionKey, resolvedModel, inputTokens, outputTokens);

    // ── Streaming response ──────────────────────────────────────────────────
    if (stream) {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        'X-Accel-Buffering': 'no',
        'X-RateLimit-Limit': RATE_LIMIT_MAX,
        'X-RateLimit-Remaining': rateLimit.remaining,
        'X-RateLimit-Reset': Math.ceil(rateLimit.reset / 1000)
      });

      for (const event of buildSSEEvents(messageId, resolvedModel, parts)) {
        res.write(`event: ${event.type}\n`);
        res.write(`data: ${JSON.stringify(event)}\n\n`);
      }
      return res.end();
    }

    // ── Non-streaming response ──────────────────────────────────────────────
    const response = buildResponse(messageId, resolvedModel, parts);
    res.writeHead(200, { 
      'Content-Type': 'application/json',
      'X-RateLimit-Limit': RATE_LIMIT_MAX,
      'X-RateLimit-Remaining': rateLimit.remaining,
      'X-RateLimit-Reset': Math.ceil(rateLimit.reset / 1000)
    });
    return res.end(JSON.stringify(response));
  }

  // 404
  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Not found', path: url.pathname }));
});

httpServer.listen(PORT, HOST, () => {
  console.log(`\n${'─'.repeat(60)}`);
  console.log('🌉 OpenCode → Anthropic Bridge (Enterprise Edition)');
  console.log(`${'─'.repeat(60)}`);
  console.log(`📡 Server:     http://${HOST}:${PORT}`);
  console.log(`📊 Dashboard:  http://${HOST}:${PORT}/`);
  console.log(`📚 API Docs:   http://${HOST}:${PORT}/docs`);
  console.log(`🏥 Health:     http://${HOST}:${PORT}/health`);
  console.log(`🤖 Model:      ${FREE_PROVIDER_ID}/${FREE_MODEL_ID}`);
  console.log(`${'─'.repeat(60)}`);
  console.log('\nEnvironment:');
  console.log(`  Dashboard:  ${DASHBOARD_ENABLED ? '✅ Enabled' : '❌ Disabled'}`);
  console.log(`  Swagger UI: ${SWAGGER_ENABLED ? '✅ Enabled' : '❌ Disabled'}`);
  console.log('\nQuick Start:');
  console.log('  export OPENCODE_API_KEY=sk-xxx');
  console.log('  export BRIDGE_AUTH_TOKEN=secret');
  console.log(`  ANTHROPIC_BASE_URL=http://${HOST}:${PORT} ANTHROPIC_AUTH_TOKEN=secret claude`);
  console.log(`${'─'.repeat(60)}\n`);
});

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\n👋 Shutting down gracefully...');
  httpServer.close();
  ocServer.close();
  process.exit(0);
});
