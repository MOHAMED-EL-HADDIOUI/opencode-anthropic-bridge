# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- Initial release of OpenCode → Anthropic Bridge
- Secure authentication with Bearer tokens
- Rate limiting (100 requests/minute per session)
- Session management for conversation context
- Streaming support via Server-Sent Events (SSE)
- Security headers (CSP, HSTS, X-Frame-Options, etc.)
- Input/output sanitization
- Docker and docker-compose support
- CLI tool for easy management
- Comprehensive test suite with Jest
- GitHub Actions CI/CD pipeline
- Security scanning with CodeQL and Snyk

## [1.0.0] - 2024-XX-XX

### Added
- First stable release
- Bridge server implementation
- Anthropic API compatibility
- OpenCode SDK integration
- Health check endpoint
- Models list endpoint
- Messages endpoint (streaming and non-streaming)
- CORS support
- Environment variable configuration
- Documentation and examples

[Unreleased]: https://github.com/yourusername/opencode-anthropic-bridge/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/yourusername/opencode-anthropic-bridge/releases/tag/v1.0.0
