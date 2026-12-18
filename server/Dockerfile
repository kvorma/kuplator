FROM oven/bun:latest as base
WORKDIR /usr/src/app

# Bun bundles almost everything into single file. USER needs to have write
# permissions to directory holding photos

COPY package.json bun.lock ./
RUN bun install --production --frozen-lockfile

COPY . .
ARG BUILD
RUN bun build --define BUILD="\"$BUILD\"" --target=bun --production --outdir=dist ./src/index.ts

FROM oven/bun:latest
WORKDIR /usr/src/app
COPY --from=base /usr/src/app/dist ./
COPY --from=base /usr/src/app/public ./public
COPY --from=base /usr/src/app/utils/healthCheck.js .

# run the app (NODE_ENV and the rest of the env come from docker-compose.yml)

USER www-data
WORKDIR /usr/src/app
ENTRYPOINT [ "bun", "./index.js" ]
