FROM node:20-alpine

WORKDIR /app

# Copy workspace files
COPY package.json ./
COPY apps/agent/package.json ./apps/agent/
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
