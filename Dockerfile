ARG NODE_BASE_IMAGE=node:24-bookworm-slim
FROM ${NODE_BASE_IMAGE} AS runtime
# Debian slim lacks a system trust bundle. Bootstrap apt HTTPS with Node's
# bundled roots, then use the regular Debian ca-certificates package.
RUN node -e 'process.stdout.write(require("node:tls").getCACertificates("bundled").join("\n")+"\n")' >/tmp/node-roots.pem \
    && sed -i 's|http://deb.debian.org|https://deb.debian.org|g' /etc/apt/sources.list.d/debian.sources \
    && apt-get -o Acquire::https::CaInfo=/tmp/node-roots.pem -o Acquire::https::Timeout=30 -o Acquire::Retries=2 -o APT::Update::Error-Mode=any update \
    && apt-get -o Acquire::https::CaInfo=/tmp/node-roots.pem -o Acquire::https::Timeout=30 -o Acquire::Retries=2 install -y --no-install-recommends ca-certificates openssl poppler-utils \
    && rm -rf /var/lib/apt/lists/* /tmp/node-roots.pem
WORKDIR /app
ENV npm_config_registry=https://registry.npmmirror.com

FROM runtime AS build
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
RUN npm ci --prefer-online --fetch-retries=5 --fetch-retry-mintimeout=20000 --fetch-retry-maxtimeout=120000 --fetch-timeout=300000
COPY apps apps
RUN npm run db:generate && npm run build

FROM runtime
COPY --from=build --chown=node:node /app /app
USER node
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4000 SERVE_WEB=true ALLOW_DEMO=false
EXPOSE 4000
HEALTHCHECK --interval=20s --timeout=5s --start-period=15s --retries=3 \
    CMD node -e 'fetch("http://127.0.0.1:"+process.env.PORT+"/api/health",{signal:AbortSignal.timeout(4000)}).then(r=>{if(!r.ok)process.exitCode=1}).catch(()=>{process.exitCode=1})'
CMD ["node", "--env-file-if-exists=.env", "apps/api/dist/index.js"]
