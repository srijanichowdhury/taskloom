FROM node:20-alpine

WORKDIR /app

# Install Python 3 so local code execution fallback works in cloud environments without Docker socket
RUN apk add --no-cache python3

# Copy workspace files
COPY package.json ./
COPY apps/agent/package.json ./apps/agent/
COPY apps/web/package.json ./apps/web/
COPY packages/shared/package.json ./packages/shared/

# Install dependencies
RUN npm install --workspace=apps/agent --workspace=packages/shared

# Copy source
COPY packages/shared ./packages/shared
COPY apps/agent ./apps/agent
COPY tsconfig.base.json ./

# Build shared package first, then agent
RUN npm run build --workspace=packages/shared
RUN npm run build --workspace=apps/agent

EXPOSE 3001

CMD ["node", "apps/agent/dist/server.js"]
