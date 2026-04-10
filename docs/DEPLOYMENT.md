# Deployment Guide

This guide covers various deployment options for the OpenCode → Anthropic Bridge.

## Table of Contents

- [Local Development](#local-development)
- [Docker Deployment](#docker-deployment)
- [Cloud Deployment](#cloud-deployment)
- [Reverse Proxy Setup](#reverse-proxy-setup)
- [Monitoring](#monitoring)

## Local Development

### Prerequisites

- Node.js 20+
- npm or yarn

### Setup

```bash
# Clone the repository
git clone https://github.com/yourusername/opencode-anthropic-bridge.git
cd opencode-anthropic-bridge

# Install dependencies
npm install

# Create environment file
cp .env.example .env
# Edit .env with your credentials

# Start development server
npm run dev
```

## Docker Deployment

### Using Docker

```bash
# Build the image
docker build -t opencode-anthropic-bridge .

# Run the container
docker run -d \
  --name opencode-bridge \
  -p 3456:3456 \
  -e OPENCODE_API_KEY=sk-xxx \
  -e BRIDGE_AUTH_TOKEN=your-secret \
  opencode-anthropic-bridge
```

### Using Docker Compose

```bash
# Start services
docker-compose up -d

# View logs
docker-compose logs -f

# Stop services
docker-compose down
```

### Docker Compose with Environment File

Create a `.env` file:

```env
OPENCODE_API_KEY=sk-xxx
BRIDGE_AUTH_TOKEN=your-secret
PORT=3456
ALLOWED_ORIGINS=https://yourdomain.com
```

Then run:

```bash
docker-compose --env-file .env up -d
```

## Cloud Deployment

### Railway

1. Fork this repository
2. Create a new project on [Railway](https://railway.app)
3. Connect your GitHub repository
4. Add environment variables in Railway dashboard
5. Deploy!

### Render

1. Fork this repository
2. Create a new Web Service on [Render](https://render.com)
3. Connect your GitHub repository
4. Set build command: `npm install`
5. Set start command: `npm start`
6. Add environment variables
7. Deploy!

### Fly.io

```bash
# Install flyctl
curl -L https://fly.io/install.sh | sh

# Login
fly auth login

# Launch app
fly launch

# Set secrets
fly secrets set OPENCODE_API_KEY=sk-xxx
fly secrets set BRIDGE_AUTH_TOKEN=your-secret

# Deploy
fly deploy
```

### AWS ECS

```bash
# Build and push to ECR
aws ecr get-login-password --region us-east-1 | docker login --username AWS --password-stdin your-account.dkr.ecr.us-east-1.amazonaws.com

docker build -t opencode-anthropic-bridge .
docker tag opencode-anthropic-bridge:latest your-account.dkr.ecr.us-east-1.amazonaws.com/opencode-anthropic-bridge:latest
docker push your-account.dkr.ecr.us-east-1.amazonaws.com/opencode-anthropic-bridge:latest

# Create ECS task definition and service
# (Use AWS Console or Terraform)
```

## Reverse Proxy Setup

### Nginx

```nginx
server {
    listen 80;
    server_name your-domain.com;
    
    location / {
        proxy_pass http://localhost:3456;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
        
        # SSE support
        proxy_buffering off;
        proxy_read_timeout 86400;
    }
}
```

### Caddy

```caddy
your-domain.com {
    reverse_proxy localhost:3456
}
```

### Traefik

```yaml
# docker-compose.yml
version: '3.8'

services:
  bridge:
    build: .
    environment:
      - OPENCODE_API_KEY=${OPENCODE_API_KEY}
      - BRIDGE_AUTH_TOKEN=${BRIDGE_AUTH_TOKEN}
    labels:
      - "traefik.enable=true"
      - "traefik.http.routers.bridge.rule=Host(`your-domain.com`)"
      - "traefik.http.routers.bridge.tls.certresolver=letsencrypt"
    networks:
      - traefik

networks:
  traefik:
    external: true
```

## Monitoring

### Health Checks

The bridge provides a health check endpoint at `GET /`:

```bash
curl http://localhost:3456/
```

### Prometheus (Optional)

To add Prometheus monitoring, uncomment the prometheus service in `docker-compose.yml`:

```yaml
prometheus:
  image: prom/prometheus:latest
  volumes:
    - ./monitoring/prometheus.yml:/etc/prometheus/prometheus.yml
  ports:
    - "9090:9090"
```

Create `monitoring/prometheus.yml`:

```yaml
global:
  scrape_interval: 15s

scrape_configs:
  - job_name: 'bridge'
    static_configs:
      - targets: ['bridge:3456']
```

### Logging

View logs:

```bash
# Docker
docker logs -f opencode-bridge

# Docker Compose
docker-compose logs -f

# Systemd
journalctl -u opencode-bridge -f
```

## Security Best Practices

1. **Use HTTPS** — Always use HTTPS in production
2. **Strong Auth Token** — Use a cryptographically secure random token
3. **Restrict CORS** — Set specific allowed origins
4. **Rate Limiting** — The bridge has built-in rate limiting
5. **Network Security** — Use firewalls and security groups
6. **Regular Updates** — Keep dependencies updated

## Troubleshooting

### Connection Refused

```bash
# Check if server is running
curl http://localhost:3456/

# Check logs
docker logs opencode-bridge
```

### Authentication Errors

```bash
# Verify auth token
curl -H "Authorization: Bearer your-token" http://localhost:3456/v1/models
```

### Rate Limiting

If you see 429 errors, wait a minute before making more requests. Rate limit is 100 requests/minute per session.
