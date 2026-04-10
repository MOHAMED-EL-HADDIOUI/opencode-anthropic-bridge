# Project Structure

This document outlines the structure and organization of the OpenCode → Anthropic Bridge project.

## Directory Structure

```
opencode-anthropic-bridge/
├── .github/                    # GitHub configuration
│   ├── ISSUE_TEMPLATE/         # Issue templates
│   │   ├── bug_report.md
│   │   └── feature_request.md
│   ├── PULL_REQUEST_TEMPLATE.md
│   └── workflows/              # GitHub Actions
│       ├── ci.yml
│       └── security.yml
├── docs/                       # Documentation
│   ├── API.md                  # API documentation
│   ├── DEPLOYMENT.md           # Deployment guide
│   └── FAQ.md                  # Frequently asked questions
├── scripts/                    # Utility scripts
│   └── setup.sh                # Interactive setup wizard
├── tests/                      # Test files
│   └── bridge.test.mjs         # Main test suite
├── bridge.mjs                  # Main server implementation
├── cli.mjs                     # CLI tool
├── package.json                # Package configuration
├── Dockerfile                  # Docker build
├── docker-compose.yml          # Docker Compose config
├── .dockerignore               # Docker ignore rules
├── .env.example                # Environment template
├── .gitignore                  # Git ignore rules
├── .eslintrc.json              # ESLint configuration
├── .prettierrc                 # Prettier configuration
├── jest.config.mjs             # Jest test configuration
├── README.md                   # Main documentation
├── CONTRIBUTING.md             # Contribution guidelines
├── CODE_OF_CONDUCT.md          # Code of conduct
├── CHANGELOG.md                # Version history
├── LICENSE                     # MIT license
└── PROJECT_STRUCTURE.md        # This file
```

## File Descriptions

### Core Files

| File | Description |
|------|-------------|
| `bridge.mjs` | Main HTTP server implementing the Anthropic-compatible API |
| `cli.mjs` | Command-line interface for managing the bridge |
| `package.json` | NPM package configuration and dependencies |

### Configuration Files

| File | Description |
|------|-------------|
| `.env.example` | Template for environment variables |
| `.gitignore` | Files and directories ignored by Git |
| `.dockerignore` | Files and directories ignored by Docker |
| `.eslintrc.json` | ESLint linting rules |
| `.prettierrc` | Prettier code formatting rules |
| `jest.config.mjs` | Jest test runner configuration |

### Docker Files

| File | Description |
|------|-------------|
| `Dockerfile` | Multi-stage Docker build configuration |
| `docker-compose.yml` | Docker Compose orchestration |

### Documentation

| File | Description |
|------|-------------|
| `README.md` | Main project documentation with quick start |
| `CONTRIBUTING.md` | Guidelines for contributors |
| `CODE_OF_CONDUCT.md` | Community standards |
| `CHANGELOG.md` | Version history and changes |
| `LICENSE` | MIT license text |
| `PROJECT_STRUCTURE.md` | This file - project organization |

### API Documentation

| File | Description |
|------|-------------|
| `docs/API.md` | Complete API reference |
| `docs/DEPLOYMENT.md` | Deployment options and guides |
| `docs/FAQ.md` | Frequently asked questions |

### CI/CD

| File | Description |
|------|-------------|
| `.github/workflows/ci.yml` | Main CI/CD pipeline |
| `.github/workflows/security.yml` | Security scanning |

### Tests

| File | Description |
|------|-------------|
| `tests/bridge.test.mjs` | Jest test suite for the bridge |

### Scripts

| File | Description |
|------|-------------|
| `scripts/setup.sh` | Interactive setup wizard |

## Key Components

### Bridge Server (`bridge.mjs`)

The main server includes:
- HTTP server with security headers
- Authentication middleware
- Rate limiting
- Session management
- Request/response format conversion
- Streaming support (SSE)
- Error handling

### CLI Tool (`cli.mjs`)

Commands:
- `start` - Start the bridge server
- `status` - Check server status
- `config` - Show configuration
- `setup` - Interactive setup wizard

### Security Features

- Bearer token authentication
- Rate limiting (100 req/min per session)
- Input/output sanitization
- CORS origin allowlist
- Security headers (CSP, HSTS, etc.)
- Request size limits

### Testing

- Jest test framework
- Coverage reporting
- Integration tests
- Security tests

## Development Workflow

1. **Setup**: Run `scripts/setup.sh` or `npm install`
2. **Development**: Use `npm run dev` for development
3. **Testing**: Run `npm test` before committing
4. **Linting**: Run `npm run lint` to check code style
5. **Building**: Docker build for deployment

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for detailed guidelines on:
- Code style
- Testing requirements
- Pull request process
- Commit message format
