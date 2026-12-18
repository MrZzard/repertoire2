# Rancher Desktop has no `docker sandbox`, so the dev plugin's loop runs in this image instead.
# Node 26, the version this repo is developed on (CI in .github/workflows/verify.yml runs 22).
FROM node:26-bookworm-slim

RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl git jq ripgrep chromium \
 && curl -fsSL https://cli.github.com/packages/githubcli-archive-keyring.gpg -o /usr/share/keyrings/githubcli-archive-keyring.gpg \
 && echo "deb [arch=amd64 signed-by=/usr/share/keyrings/githubcli-archive-keyring.gpg] https://cli.github.com/packages stable main" > /etc/apt/sources.list.d/github-cli.list \
 && apt-get update \
 && apt-get install -y --no-install-recommends gh \
 && rm -rf /var/lib/apt/lists/*

# Chromium's own sandbox needs user namespaces, which Docker's default profile denies, so it would not start. It only
# renders this repo's diagrams for check-diagrams.mjs, inside a container that is already the boundary.
# Debian's launcher resets CHROMIUM_FLAGS, then sources each file in /etc/chromium.d.
RUN echo 'export CHROMIUM_FLAGS="$CHROMIUM_FLAGS --no-sandbox"' > /etc/chromium.d/no-sandbox

RUN npm install -g --allow-scripts=@anthropic-ai/claude-code @anthropic-ai/claude-code

# impeccable's design detector, the engine your ~/.claude/skills/impeccable pins: sandbox.sh passes its version and its
# checksum from that skill's engine-checksums.txt, so the image follows the skill's updates and never runs an unverified
# download. The engine needs nothing from the skill folder to run the hook.
ARG IMPECCABLE_VERSION
ARG IMPECCABLE_SHA256
RUN curl -fsSL --retry 2 -o /usr/local/bin/impeccable \
      "https://github.com/pbakaus/impeccable/releases/download/engine-v${IMPECCABLE_VERSION}/impeccable-linux-x64" \
 && echo "${IMPECCABLE_SHA256}  /usr/local/bin/impeccable" | sha256sum -c --quiet \
 && chmod 755 /usr/local/bin/impeccable

# The detector's hooks, as on Windows. Managed settings are root-owned and outrank every other settings file, so a
# session can't turn its own design checks off. The folder is made first: COPY --chmod would give a folder it creates the
# file's 644, which `node` can't enter.
RUN mkdir -p /etc/claude-code
COPY --chmod=644 managed-settings.json /etc/claude-code/managed-settings.json

# Pushes authenticate with GH_TOKEN through gh; the container has no other GitHub credentials.
RUN git config --system credential.https://github.com.helper '!gh auth git-credential'

# Created here so the named volumes, and the folders of the bind mounts inside the workspace volume,
# start owned by `node`: Docker would create a missing one owned by root, and the checkout couldn't write there.
RUN mkdir -p /home/node/.claude /home/node/agent-work/workspace /workspace/node_modules /workspace/.claude \
 && chown -R node:node /home/node/.claude /home/node/agent-work /workspace

COPY --chmod=755 clone-workspace.sh /usr/local/bin/clone-workspace
ENTRYPOINT ["clone-workspace"]

# Keeps the sign-in and settings in the one volume mounted on ~/.claude.
ENV CLAUDE_CONFIG_DIR=/home/node/.claude
ENV DISABLE_AUTOUPDATER=1

# The e2e tests run on the Chromium installed above (playwright.config.ts reads this): Playwright's own browser
# download stalls inside the container, so no session downloads one.
ENV PLAYWRIGHT_CHROMIUM_PATH=/usr/bin/chromium

# sandbox.sh mounts the dev plugin here; dev-loop is in its bin/.
ENV PATH=/opt/dev/bin:$PATH

USER node
WORKDIR /workspace

# sandbox.sh prunes the untagged images that carry this label: the old builds a rebuild leaves behind.
# Last, so adding it reused every cached layer above.
LABEL sandbox=repertoire2
