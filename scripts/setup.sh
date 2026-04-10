#!/bin/bash

# OpenCode → Anthropic Bridge Setup Script
# This script helps you set up the bridge quickly

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${BLUE}"
echo "╔════════════════════════════════════════════════════════════╗"
echo "║     OpenCode → Anthropic Bridge Setup Wizard              ║"
echo "║                                                            ║"
echo "║  Bridge: OpenCode free models → Anthropic API → Claude    ║"
echo "╚════════════════════════════════════════════════════════════╝"
echo -e "${NC}"
echo ""

# Check Node.js version
echo -e "${BLUE}Checking Node.js version...${NC}"
if ! command -v node &> /dev/null; then
    echo -e "${RED}❌ Node.js is not installed. Please install Node.js 20+ first.${NC}"
    exit 1
fi

NODE_VERSION=$(node -v | cut -d'v' -f2 | cut -d'.' -f1)
if [ "$NODE_VERSION" -lt 20 ]; then
    echo -e "${RED}❌ Node.js version 20+ is required. Current version: $(node -v)${NC}"
    exit 1
fi
echo -e "${GREEN}✅ Node.js $(node -v) is installed${NC}"
echo ""

# Install dependencies
echo -e "${BLUE}Installing dependencies...${NC}"
npm install
echo -e "${GREEN}✅ Dependencies installed${NC}"
echo ""

# Check for .env file
if [ ! -f .env ]; then
    echo -e "${BLUE}Creating .env file...${NC}"
    cp .env.example .env
    echo -e "${GREEN}✅ Created .env file${NC}"
    echo ""
    
    # Prompt for OpenCode API key
    echo -e "${YELLOW}Please enter your OpenCode API key:${NC}"
    echo -e "${YELLOW}(Get one at: https://opencode.ai/zen)${NC}"
    read -s OPENCODE_API_KEY
    echo ""
    
    if [ -z "$OPENCODE_API_KEY" ]; then
        echo -e "${RED}❌ API key is required${NC}"
        exit 1
    fi
    
    # Update .env file
    sed -i "s|OPENCODE_API_KEY=.*|OPENCODE_API_KEY=$OPENCODE_API_KEY|" .env
    
    # Generate random auth token
    AUTH_TOKEN=$(openssl rand -hex 32)
    sed -i "s|BRIDGE_AUTH_TOKEN=.*|BRIDGE_AUTH_TOKEN=$AUTH_TOKEN|" .env
    
    echo -e "${GREEN}✅ Configuration saved to .env${NC}"
    echo ""
else
    echo -e "${YELLOW}⚠️  .env file already exists. Skipping configuration.${NC}"
    echo ""
fi

# Display configuration
echo -e "${BLUE}Current configuration:${NC}"
echo ""
grep -E "^(PORT|HOST|ALLOWED_ORIGINS|LOG_LEVEL)" .env | while read line; do
    echo -e "  ${GREEN}$line${NC}"
done
echo ""

# Generate auth token info
AUTH_TOKEN=$(grep "BRIDGE_AUTH_TOKEN" .env | cut -d'=' -f2)
echo -e "${BLUE}Your bridge authentication token:${NC}"
echo -e "  ${YELLOW}$AUTH_TOKEN${NC}"
echo ""

# Test the bridge
echo -e "${BLUE}Testing the bridge...${NC}"

# Start the bridge in background
OPENCODE_API_KEY=$(grep "OPENCODE_API_KEY" .env | cut -d'=' -f2) \
BRIDGE_AUTH_TOKEN=$AUTH_TOKEN \
node bridge.mjs &
BRIDGE_PID=$!

# Wait for server to start
sleep 3

# Test health endpoint
if curl -s http://localhost:3456/ > /dev/null; then
    echo -e "${GREEN}✅ Bridge is running successfully!${NC}"
else
    echo -e "${RED}❌ Bridge failed to start${NC}"
    kill $BRIDGE_PID 2>/dev/null || true
    exit 1
fi

# Stop the test server
kill $BRIDGE_PID 2>/dev/null || true

echo ""
echo -e "${GREEN}╔════════════════════════════════════════════════════════════╗${NC}"
echo -e "${GREEN}║                   Setup Complete! 🎉                       ║${NC}"
echo -e "${GREEN}╚════════════════════════════════════════════════════════════╝${NC}"
echo ""
echo -e "${BLUE}To start the bridge:${NC}"
echo -e "  ${YELLOW}npm start${NC}"
echo ""
echo -e "${BLUE}To use with Claude Code:${NC}"
echo -e "  ${YELLOW}ANTHROPIC_BASE_URL=http://localhost:3456 \\\${NC}"
echo -e "  ${YELLOW}ANTHROPIC_AUTH_TOKEN=$AUTH_TOKEN \\\${NC}"
echo -e "  ${YELLOW}claude${NC}"
echo ""
echo -e "${BLUE}For more information:${NC}"
echo -e "  ${YELLOW}https://github.com/yourusername/opencode-anthropic-bridge${NC}"
echo ""
