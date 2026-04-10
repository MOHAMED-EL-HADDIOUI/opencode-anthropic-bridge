# Contributing to OpenCode → Anthropic Bridge

First off, thank you for considering contributing to this project! 🎉

## How Can I Contribute?

### Reporting Bugs

Before creating a bug report, please check if the issue already exists. When creating a bug report, include as many details as possible:

- **Use a clear and descriptive title**
- **Describe the exact steps to reproduce the problem**
- **Provide specific examples** (commands, code snippets, etc.)
- **Describe the behavior you observed** and what behavior you expected
- **Include your environment details** (Node.js version, OS, etc.)

### Suggesting Enhancements

Enhancement suggestions are tracked as GitHub issues. When creating an enhancement suggestion:

- **Use a clear and descriptive title**
- **Provide a step-by-step description of the suggested enhancement**
- **Provide specific examples** to demonstrate the enhancement
- **Explain why this enhancement would be useful**

### Pull Requests

1. Fork the repository
2. Create a new branch from `main` (`git checkout -b feature/my-feature`)
3. Make your changes
4. Run the tests (`npm test`)
5. Commit your changes (`git commit -am 'Add new feature'`)
6. Push to the branch (`git push origin feature/my-feature`)
7. Create a new Pull Request

## Development Setup

### Prerequisites

- Node.js 20+
- npm or yarn

### Setup

```bash
# Clone your fork
git clone https://github.com/yourusername/opencode-anthropic-bridge.git
cd opencode-anthropic-bridge

# Install dependencies
npm install

# Create environment file
cp .env.example .env
# Edit .env with your test credentials

# Run tests
npm test

# Start development server
npm run dev
```

## Code Style

- Use 2 spaces for indentation
- Use single quotes for strings
- Add trailing commas
- Maximum line length: 100 characters
- Run `npm run lint` before committing

## Testing

- Write tests for new features
- Ensure all tests pass before submitting PR
- Aim for >80% code coverage

## Documentation

- Update README.md if you change functionality
- Add JSDoc comments for new functions
- Update CHANGELOG.md for notable changes

## Commit Messages

Use conventional commits format:

- `feat:` New feature
- `fix:` Bug fix
- `docs:` Documentation changes
- `style:` Code style changes (formatting, etc.)
- `refactor:` Code refactoring
- `test:` Test changes
- `chore:` Build process or auxiliary tool changes

Example: `feat: add support for custom model mapping`

## Questions?

Feel free to open an issue with your question or join our discussions.

Thank you for contributing! 🚀
