/**
 * Bridge Server Tests
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import http from 'http';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Mock environment variables
process.env.OPENCODE_API_KEY = 'test-opencode-key';
process.env.BRIDGE_AUTH_TOKEN = 'test-bridge-token';
process.env.PORT = '3457'; // Use different port for tests

let server;
let baseUrl;

describe('Bridge Server', () => {
  beforeAll(async () => {
    // Import the bridge module after setting env vars
    const bridgeModule = await import('../bridge.mjs');
    // Wait for server to start
    await new Promise(resolve => setTimeout(resolve, 2000));
    baseUrl = `http://localhost:${process.env.PORT}`;
  });

  afterAll(async () => {
    if (server) {
      server.close();
    }
  });

  describe('Health Check', () => {
    it('should return health status on GET /health', async () => {
      const response = await fetch(`${baseUrl}/health`);
      expect(response.status).toBe(200);
      
      const data = await response.json();
      expect(data.status).toBe('healthy');
      expect(data.bridge).toBe('opencode → anthropic');
      expect(data.model).toContain('opencode');
    });
  });

  describe('Models Endpoint', () => {
    it('should return list of models on GET /v1/models', async () => {
      const response = await fetch(`${baseUrl}/v1/models`, {
        headers: {
          'Authorization': 'Bearer test-bridge-token'
        }
      });
      expect(response.status).toBe(200);
      
      const data = await response.json();
      expect(data.data).toBeInstanceOf(Array);
      expect(data.data.length).toBeGreaterThan(0);
      expect(data.data[0]).toHaveProperty('id');
      expect(data.data[0]).toHaveProperty('object', 'model');
    });
  });

  describe('Authentication', () => {
    it('should reject requests without auth token', async () => {
      const response = await fetch(`${baseUrl}/v1/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: [] })
      });
      
      expect(response.status).toBe(401);
      const data = await response.json();
      expect(data.error).toBe('Unauthorized');
    });

    it('should reject requests with invalid auth token', async () => {
      const response = await fetch(`${baseUrl}/v1/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer invalid-token'
        },
        body: JSON.stringify({ messages: [] })
      });
      
      expect(response.status).toBe(401);
    });

    it('should accept requests with valid auth token', async () => {
      // This will fail with 500 because we don't have a real OpenCode API
      // but it proves auth is working
      const response = await fetch(`${baseUrl}/v1/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer test-bridge-token'
        },
        body: JSON.stringify({ messages: [{ role: 'user', content: 'Hello' }] })
      });
      
      // Should not be 401 (auth passed)
      expect(response.status).not.toBe(401);
    });
  });

  describe('CORS', () => {
    it('should handle OPTIONS requests', async () => {
      const response = await fetch(`${baseUrl}/v1/messages`, {
        method: 'OPTIONS'
      });
      
      expect(response.status).toBe(204);
      expect(response.headers.get('access-control-allow-methods')).toContain('POST');
    });

    it('should include CORS headers', async () => {
      const response = await fetch(`${baseUrl}/health`);
      expect(response.headers.get('access-control-allow-origin')).toBeDefined();
    });
  });

  describe('Security Headers', () => {
    it('should include security headers', async () => {
      const response = await fetch(`${baseUrl}/health`);
      
      expect(response.headers.get('x-content-type-options')).toBe('nosniff');
      expect(response.headers.get('x-frame-options')).toBe('DENY');
      expect(response.headers.get('x-xss-protection')).toBe('1; mode=block');
    });
  });

  describe('Request Validation', () => {
    it('should reject requests that are too large', async () => {
      const largeContent = 'x'.repeat(2 * 1024 * 1024); // 2MB
      
      const response = await fetch(`${baseUrl}/v1/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer test-bridge-token'
        },
        body: JSON.stringify({ messages: [{ role: 'user', content: largeContent }] })
      });
      
      expect(response.status).toBe(413);
    });

    it('should reject invalid JSON', async () => {
      const response = await fetch(`${baseUrl}/v1/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer test-bridge-token'
        },
        body: 'invalid json'
      });
      
      expect(response.status).toBe(400);
    });
  });

  describe('404 Handling', () => {
    it('should return 404 for unknown routes', async () => {
      const response = await fetch(`${baseUrl}/unknown-route`);
      expect(response.status).toBe(404);
      
      const data = await response.json();
      expect(data.error).toBe('Not found');
    }, 5000); // 5 second timeout
  });
});

describe('Utility Functions', () => {
  describe('Rate Limiting', () => {
    it('should track request counts per session', async () => {
      // Rate limiting is tested indirectly through the API
      const sessionId = 'test-session';
      
      // Make multiple requests
      for (let i = 0; i < 5; i++) {
        const response = await fetch(`${baseUrl}/v1/messages`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': 'Bearer test-bridge-token',
            'x-session-id': sessionId
          },
          body: JSON.stringify({ messages: [{ role: 'user', content: 'test' }] })
        });
        
        // Should not be rate limited
        expect(response.status).not.toBe(429);
      }
    });
  });
});
