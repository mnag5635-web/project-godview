FROM node:22-slim
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates && rm -rf /var/lib/apt/lists/*
ARG BRANCH=main
RUN git clone --depth 1 --branch ${BRANCH} https://github.com/mnag5635-web/project-godview /app
WORKDIR /app
USER node
ENV HOST=0.0.0.0 PORT=7860 GODVIEW_SHARED=1
EXPOSE 7860
CMD ["node","server.mjs"]
