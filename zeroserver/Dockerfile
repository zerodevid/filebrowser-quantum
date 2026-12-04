# Thin image: reuse the official stable image (alpine + ffmpeg) and swap in our own build.
ARG BASE=gtstef/filebrowser:stable
FROM ${BASE}
COPY --chown=filebrowser:1000 filebrowser ./filebrowser
COPY --chown=filebrowser:1000 dist/ ./internal/web/dist/
RUN [ "./filebrowser", "version" ]
