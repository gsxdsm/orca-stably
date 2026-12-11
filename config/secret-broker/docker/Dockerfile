# orca-secretd as a sidecar for a Linux orcad (orca-ha). Build from the repo root after `pnpm build:cli`:
#   docker build -f config/secret-broker/docker/Dockerfile -t orca-secretd .
# The token comes in as a Docker secret at /run/secrets/op_sa_token, mounted into this container only.
FROM node:24-bookworm-slim
ARG OP_VERSION=2.32.0
ARG TARGETARCH=amd64
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl unzip \
  && curl -fsSLo /tmp/op.zip "https://cache.agilebits.com/dist/1P/op2/pkg/v${OP_VERSION}/op_linux_${TARGETARCH}_v${OP_VERSION}.zip" \
  && unzip -d /usr/local/bin /tmp/op.zip op && rm /tmp/op.zip \
  && apt-get purge -y curl unzip && rm -rf /var/lib/apt/lists/*
RUN groupadd -g 4711 orcasecretclients && useradd -u 4710 -g orcasecretclients -M -d /var/lib/orca-secretd -s /usr/sbin/nologin orcasecrets
COPY out/cli/secret-broker/*.js /opt/orca-secretd/cli/secret-broker/
COPY out/shared/secrets/*.js /opt/orca-secretd/shared/secrets/
COPY src/packages/process-host/package.json /opt/orca-secretd/node_modules/@orca/process-host/
COPY src/packages/process-host/dist/*.js /opt/orca-secretd/node_modules/@orca/process-host/dist/
COPY config/secret-broker/docker/config.json /opt/orca-secretd/config.json
USER orcasecrets
# /var/lib/orca-secretd: state volume (audit log, pauses). /run/orca-secretd: socket volume shared
# with the orcad container. /etc/orca-secretd/approvers.json: read-only bind mount.
VOLUME ["/var/lib/orca-secretd", "/run/orca-secretd"]
ENTRYPOINT ["node", "/opt/orca-secretd/cli/secret-broker/orca-secretd.js", "--config", "/opt/orca-secretd/config.json"]
