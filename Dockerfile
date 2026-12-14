FROM docker.io/library/node:22-alpine
WORKDIR /app
COPY public ./public
COPY scripts/serve.mjs ./scripts/serve.mjs
ENV HOST=0.0.0.0 PORT=8797
USER node
EXPOSE 8797
CMD ["node", "scripts/serve.mjs"]
