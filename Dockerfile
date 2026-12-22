FROM docker.io/library/node:22-alpine
WORKDIR /app
COPY public ./public
COPY scripts/serve.mjs scripts/open-page.mjs ./scripts/
ENV HOST=0.0.0.0 PORT=8797 NODE_ENV=production
USER node
EXPOSE 8797
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8797)+'/').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "scripts/serve.mjs"]
