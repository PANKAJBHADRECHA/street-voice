FROM node:24-bookworm-slim
WORKDIR /app
COPY server.mjs local-env.mjs realtime-server.mjs speaker-id.mjs speaker-embedding.py ./
COPY public ./public
USER node
EXPOSE 3000
CMD ["node", "server.mjs"]
