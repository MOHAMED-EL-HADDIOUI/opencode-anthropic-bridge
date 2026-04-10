/**
 * OpenCode API Wrapper
 * 
 * Comprehensive wrapper for the OpenCode SDK providing:
 * - Session management
 * - Message handling
 * - Token tracking
 * - Usage analytics
 */

import { createOpencode } from '@opencode-ai/sdk';

class OpenCodeAPI {
  constructor(apiKey) {
    this.apiKey = apiKey;
    this.client = null;
    this.server = null;
    this.sessions = new Map();
    this.usageStats = new Map();
  }

  async initialize() {
    const { client, server } = await createOpencode({
      config: {
        provider: {
          opencode: {
            options: { apiKey: this.apiKey }
          }
        }
      }
    });
    
    this.client = client;
    this.server = server;
    
    console.log(`✅ OpenCode client initialized: ${server.url}`);
    return this;
  }

  // ─── Session Management ───────────────────────────────────────────────────

  async createSession(title = 'bridge-session') {
    try {
      const result = await this.client.session.create({
        body: { title }
      });
      
      const sessionId = result.data.id;
      this.sessions.set(sessionId, {
        id: sessionId,
        title,
        createdAt: Date.now(),
        messages: [],
        tokenUsage: { input: 0, output: 0 }
      });
      
      return sessionId;
    } catch (error) {
      console.error('Failed to create session:', error.message);
      throw error;
    }
  }

  async getSession(sessionId) {
    try {
      const result = await this.client.session.get({
        path: { id: sessionId }
      });
      return result.data;
    } catch (error) {
      console.error('Failed to get session:', error.message);
      throw error;
    }
  }

  async listSessions(limit = 20, offset = 0) {
    try {
      const result = await this.client.session.list({
        query: { limit, offset }
      });
      return result.data;
    } catch (error) {
      console.error('Failed to list sessions:', error.message);
      throw error;
    }
  }

  async deleteSession(sessionId) {
    try {
      await this.client.session.delete({
        path: { id: sessionId }
      });
      this.sessions.delete(sessionId);
      return true;
    } catch (error) {
      console.error('Failed to delete session:', error.message);
      throw error;
    }
  }

  // ─── Message Handling ─────────────────────────────────────────────────────

  async sendMessage(sessionId, message, options = {}) {
    const {
      model = { providerID: 'opencode', modelID: 'minimax-m2.5-free' },
      // stream = false, // Not used in this function
      temperature = 0.7,
      maxTokens = 4096
    } = options;

    try {
      const startTime = Date.now();
      
      const result = await this.client.session.prompt({
        path: { id: sessionId },
        body: {
          model,
          parts: [{ type: 'text', text: message }],
          temperature,
          maxTokens
        }
      });

      const duration = Date.now() - startTime;
      const parts = result.data?.parts || [];
      const responseText = parts
        .filter(p => p.type === 'text')
        .map(p => p.text)
        .join('');

      // Track usage
      const inputTokens = Math.ceil(message.length / 4);
      const outputTokens = Math.ceil(responseText.length / 4);
      this.trackUsage(sessionId, inputTokens, outputTokens);

      return {
        success: true,
        sessionId,
        response: responseText,
        parts,
        usage: {
          inputTokens,
          outputTokens,
          totalTokens: inputTokens + outputTokens
        },
        duration,
        model
      };
    } catch (error) {
      console.error('Failed to send message:', error.message);
      throw error;
    }
  }

  async sendStreamingMessage(sessionId, message, onChunk, options = {}) {
    const {
      model = { providerID: 'opencode', modelID: 'minimax-m2.5-free' },
      temperature = 0.7,
      maxTokens = 4096
    } = options;

    try {
      const startTime = Date.now();
      let fullResponse = '';

      // Note: OpenCode SDK streaming implementation may vary
      // This is a placeholder for streaming support
      const result = await this.client.session.prompt({
        path: { id: sessionId },
        body: {
          model,
          parts: [{ type: 'text', text: message }],
          temperature,
          maxTokens,
          stream: true
        }
      });

      const parts = result.data?.parts || [];
      
      for (const part of parts) {
        if (part.type === 'text' && part.text) {
          fullResponse += part.text;
          if (onChunk) {
            onChunk(part.text, part);
          }
        }
      }

      const duration = Date.now() - startTime;
      const inputTokens = Math.ceil(message.length / 4);
      const outputTokens = Math.ceil(fullResponse.length / 4);
      this.trackUsage(sessionId, inputTokens, outputTokens);

      return {
        success: true,
        sessionId,
        response: fullResponse,
        usage: {
          inputTokens,
          outputTokens,
          totalTokens: inputTokens + outputTokens
        },
        duration
      };
    } catch (error) {
      console.error('Failed to send streaming message:', error.message);
      throw error;
    }
  }

  // ─── Message History ──────────────────────────────────────────────────────

  async getMessages(sessionId, limit = 50, offset = 0) {
    try {
      const result = await this.client.session.messages({
        path: { id: sessionId },
        query: { limit, offset }
      });
      return result.data;
    } catch (error) {
      console.error('Failed to get messages:', error.message);
      throw error;
    }
  }

  // ─── Model Information ────────────────────────────────────────────────────

  async listModels() {
    try {
      const result = await this.client.model.list();
      return result.data;
    } catch (error) {
      console.error('Failed to list models:', error.message);
      throw error;
    }
  }

  async getModelInfo(modelId, providerId = 'opencode') {
    try {
      const result = await this.client.model.get({
        path: { providerID: providerId, modelID: modelId }
      });
      return result.data;
    } catch (error) {
      console.error('Failed to get model info:', error.message);
      throw error;
    }
  }

  // ─── Usage Tracking ───────────────────────────────────────────────────────

  trackUsage(sessionId, inputTokens, outputTokens) {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.tokenUsage.input += inputTokens;
      session.tokenUsage.output += outputTokens;
    }

    // Global stats
    const date = new Date().toISOString().slice(0, 10);
    if (!this.usageStats.has(date)) {
      this.usageStats.set(date, { input: 0, output: 0, requests: 0 });
    }
    const stats = this.usageStats.get(date);
    stats.input += inputTokens;
    stats.output += outputTokens;
    stats.requests += 1;
  }

  getUsageStats(sessionId = null) {
    if (sessionId) {
      const session = this.sessions.get(sessionId);
      return session ? session.tokenUsage : null;
    }

    // Return global stats
    return {
      sessions: Array.from(this.sessions.entries()).map(([id, data]) => ({
        id,
        title: data.title,
        tokenUsage: data.tokenUsage,
        messageCount: data.messages.length
      })),
      daily: Array.from(this.usageStats.entries()).map(([date, stats]) => ({
        date,
        ...stats
      }))
    };
  }

  // ─── Cleanup ──────────────────────────────────────────────────────────────

  async cleanup() {
    console.log('🧹 Cleaning up OpenCode client...');
    
    // Close all sessions
    for (const [sessionId] of this.sessions) {
      try {
        await this.deleteSession(sessionId);
      } catch (error) {
        console.warn(`Failed to delete session ${sessionId}:`, error.message);
      }
    }
    
    if (this.server) {
      this.server.close();
    }
    
    console.log('✅ Cleanup complete');
  }
}

// Factory function
export async function createOpenCodeAPI(apiKey) {
  const api = new OpenCodeAPI(apiKey);
  await api.initialize();
  return api;
}

export { OpenCodeAPI };
export default OpenCodeAPI;
