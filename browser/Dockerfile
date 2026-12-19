FROM node:22-alpine
RUN apk add --no-cache chromium font-noto-cjk && chromium --version
WORKDIR /app
RUN npm install --no-fund --no-audit --ignore-scripts playwright-core@1.57.0
COPY index.cjs .
USER node
CMD ["node","index.cjs"]
