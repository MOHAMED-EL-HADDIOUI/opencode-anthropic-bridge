<div align="center">

<img src="assets/logo.png" alt="OpenCode Bridge Logo" width="120" height="120">

# 🌉 OpenCode → Anthropic Bridge

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=for-the-badge)](https://opensource.org/licenses/MIT)
[![Node.js](https://img.shields.io/badge/Node.js-20+-green.svg?style=for-the-badge)](https://nodejs.org/)
[![Docker](https://img.shields.io/badge/Docker-Ready-blue.svg?style=for-the-badge)](https://docker.com)
[![Tests](https://img.shields.io/badge/Tests-Jest-brightgreen.svg?style=for-the-badge)](https://jestjs.io/)
[![Swagger](https://img.shields.io/badge/Swagger-UI-orange.svg?style=for-the-badge)](https://swagger.io/)

**A secure, production-ready bridge that enables Claude Code CLI to use OpenCode's free AI models through an Anthropic-compatible API.**

[🚀 Quick Start](#-quick-start) • [📊 Dashboard](#-dashboard) • [📚 API Docs](#-api-documentation) • [🐳 Docker](#-docker-deployment) • [🤝 Contributing](#-contributing)

<img src="assets/social-preview.png" alt="OpenCode Bridge Banner" width="100%">

</div>

---

## ✨ Features

<table>
<tr>
<td width="50%">

### 🔐 Security First
- Bearer token authentication
- Rate limiting (100 req/min per session)
- Input/output sanitization
- Security headers (CSP, HSTS, X-Frame-Options)
- CORS origin allowlist

</td>
<td width="50%">

### 📊 Real-time Dashboard
- Live request analytics
- Token usage tracking
- Session monitoring
- Request history charts
- Error tracking

</td>
</tr>
<tr>
<td width="50%">

### 📚 API Documentation
- Interactive Swagger UI
- Complete OpenAPI spec
- Code examples
- Authentication guides

</td>
<td width="50%">

### 🐳 Production Ready
- Docker & Docker Compose
- Health checks
- Graceful shutdown
- Environment configuration
- CI/CD pipelines

</td>
</tr>
</table>

---

## 🚀 Quick Start

### Prerequisites

- [Node.js](https://nodejs.org/) 20+ (or [Docker](https://docker.com))
- An [OpenCode Zen](https://opencode.ai/zen) API key

### Option 1: NPM (Recommended)

```bash
# Clone the repository
git clone https://github.com/yourusername/opencode-anthropic-bridge.git
cd opencode-anthropic-bridge

# Install dependencies
npm install

# Configure environment
cp .env.example .env
# Edit .env with your OpenCode API key

# Start the bridge
npm start
```

### Option 2: Docker (One-liner)

```bash
docker run -d \
  -p 3456:3456 \
  -e OPENCODE_API_KEY=sk-xxx \
  -e BRIDGE_AUTH_TOKEN=your-secret \
  ghcr.io/yourusername/opencode-anthropic-bridge:latest
```

### Use with Claude Code

```bash
ANTHROPIC_BASE_URL=http://localhost:3456 \
ANTHROPIC_AUTH_TOKEN=your-bridge-token \
claude
```

---

## 📊 Dashboard

The bridge comes with a beautiful, real-time dashboard for monitoring:

<div align="center">

| Feature | Description |
|---------|-------------|
| 🟢 **Live Status** | Real-time server health and uptime |
| 📈 **Request Metrics** | Total requests, tokens used, active sessions |
| 👥 **Session Tracking** | Monitor active conversations |
| 🤖 **Model Analytics** | Usage breakdown by model |
| 📊 **Hourly Charts** | Request history visualization |

</div>

**Access the dashboard at:** `http://localhost:3456/`

---

## 📚 API Documentation

Interactive Swagger UI documentation is available at:

```
http://localhost:3456/docs
```

### Key Endpoints

| Endpoint | Method | Description | Auth Required |
|----------|--------|-------------|---------------|
| `/` | GET | Dashboard | No |
| `/docs` | GET | Swagger UI | No |
| `/health` | GET | Health check | No |
| `/api/analytics` | GET | Usage analytics | ✅ |
| `/api/sessions` | GET | Active sessions | ✅ |
| `/v1/models` | GET | List models | ✅ |
| `/v1/messages` | POST | Send messages | ✅ |

### Example API Call

```bash
curl -X POST http://localhost:3456/v1/messages \
  -H "Authorization: Bearer your-token" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "claude-3-5-sonnet-20241022",
    "messages": [{"role": "user", "content": "Hello!"}],
    "stream": false
  }'
```

---

## 🔧 Configuration

### Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `OPENCODE_API_KEY` | ✅ | - | Your OpenCode Zen API key |
| `BRIDGE_AUTH_TOKEN` | ✅ | - | Authentication token |
| `PORT` | ❌ | `3456` | HTTP server port |
| `HOST` | ❌ | `127.0.0.1` | Server bind address |
| `DASHBOARD_ENABLED` | ❌ | `true` | Enable web dashboard |
| `SWAGGER_ENABLED` | ❌ | `true` | Enable Swagger UI |
| `ALLOWED_ORIGINS` | ❌ | `*` | CORS origins |
| `LOG_LEVEL` | ❌ | `info` | Logging level |

### Example `.env` file

```env
OPENCODE_API_KEY=sk-your-opencode-key-here
BRIDGE_AUTH_TOKEN=your-secure-bridge-token
PORT=3456
HOST=127.0.0.1
DASHBOARD_ENABLED=true
SWAGGER_ENABLED=true
ALLOWED_ORIGINS=http://localhost:3000
```

---

## 🐳 Docker Deployment

### Using Docker Compose

```bash
# Start services
docker-compose up -d

# View logs
docker-compose logs -f

# Stop services
docker-compose down
```

### Building from Source

```bash
# Build image
docker build -t opencode-bridge .

# Run container
docker run -d \
  --name opencode-bridge \
  -p 3456:3456 \
  --env-file .env \
  opencode-bridge
```

---

## ☁️ Cloud Deployment

### Railway

[![Deploy on Railway](https://railway.app/button.svg)](https://railway.app/template/your-template)

### Render

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy)

### Fly.io

```bash
fly launch
fly secrets set OPENCODE_API_KEY=sk-xxx
fly secrets set BRIDGE_AUTH_TOKEN=secret
fly deploy
```

---

## 🛠️ CLI Tool

The bridge includes a CLI for easy management:

```bash
# Start the server
opencode-bridge start

# Check status
opencode-bridge status

# View configuration
opencode-bridge config

# Interactive setup
opencode-bridge setup
```

---

## 🧪 Testing

```bash
# Run tests
npm test

# Run with coverage
npm run test:coverage

# Run in watch mode
npm run test:watch
```

---

## 📁 Project Structure

```
opencode-anthropic-bridge/
├── 📁 assets/              # Logo and images
├── 📁 .github/             # GitHub Actions & templates
├── 📁 docs/                # Documentation
├── 📁 scripts/             # Utility scripts
├── 📁 tests/               # Test suite
├── bridge.mjs              # Main server
├── cli.mjs                 # CLI tool
├── package.json            # Package config
├── Dockerfile              # Docker build
└── docker-compose.yml      # Docker orchestration
```

---

## 🤝 Contributing

We welcome contributions! Please see our [Contributing Guide](CONTRIBUTING.md) for details.

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

---

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

---

## 🙏 Acknowledgments

- [OpenCode](https://opencode.ai/) for providing free AI model access
- [Anthropic](https://anthropic.com/) for Claude Code CLI
- The open-source community for inspiration and support

---

<div align="center">

**[⬆ Back to Top](#-opencode--anthropic-bridge)**

Made with ❤️ by the open-source community

[![Stars](https://img.shields.io/github/stars/yourusername/opencode-anthropic-bridge?style=social)](https://github.com/yourusername/opencode-anthropic-bridge/stargazers)
[![Forks](https://img.shields.io/github/forks/yourusername/opencode-anthropic-bridge?style=social)](https://github.com/yourusername/opencode-anthropic-bridge/network)

</div>
