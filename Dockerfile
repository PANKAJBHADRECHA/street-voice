FROM node:24-bookworm-slim
WORKDIR /app
COPY server.mjs local-speech.mjs ./
COPY public ./public
USER node
EXPOSE 3000
CMD ["node", "server.mjs"]
