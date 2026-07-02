# Reference Dockerfile — m7-03 lab (Containerization with Docker for ML).
#
# Multi-stage build that:
#   * Stage 1 (builder)  — fetches the ONNX Runtime release, compiles the
#                          provided C verifier against it, and validates
#                          the bundled model.onnx artifact.
#   * Stage 2 (runtime)  — ships only the compiled binary, the ONNX
#                          Runtime shared library, the model file, and
#                          a non-root user. No compilers, no tarballs.
#
# Before building: copy your cat-detection model.onnx from the m6-09
# assessment into the repo root. The file is gitignored by default — do
# NOT commit it.
#
# Build:    docker build -t <ns>/m7-03-cat-detection:v1 .
# Run:      docker run --rm <ns>/m7-03-cat-detection:v1
# Verify:   uid should be 1001; image size should be < ~250 MB

ARG ORT_VERSION=1.20.1

# ──────────────────────────────────────────────────────────────
# Stage 1 — builder
# ──────────────────────────────────────────────────────────────
FROM debian:12-slim@sha256:0104b334637a5f19aa9c983a91b54c89887c0984081f2068983107a6f6c21eeb AS builder
ARG ORT_VERSION

RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential ca-certificates curl file \
    && rm -rf /var/lib/apt/lists/*

# Fetch and extract the official ONNX Runtime release tarball
WORKDIR /opt
RUN curl -sSL -o ort.tgz \
    "https://github.com/microsoft/onnxruntime/releases/download/v${ORT_VERSION}/onnxruntime-linux-x64-${ORT_VERSION}.tgz" \
    && tar -xzf ort.tgz \
    && mv "onnxruntime-linux-x64-${ORT_VERSION}" onnxruntime \
    && rm ort.tgz

# Compile the model verifier against the extracted library
WORKDIR /build
COPY src/check_model.c .
RUN mkdir -p /out \
    && gcc -O2 -o /out/check_model check_model.c \
    -I/opt/onnxruntime/include \
    -L/opt/onnxruntime/lib \
    -lonnxruntime

# Validation gate — fail the build now if the model is missing/empty/bogus
COPY model.onnx /tmp/model.onnx
RUN test -s /tmp/model.onnx \
    && file /tmp/model.onnx | grep -qi onnx \
    && echo "Model SHA-256: $(sha256sum /tmp/model.onnx | awk '{print $1}')" \
    && echo "Model size:    $(stat -c%s /tmp/model.onnx) bytes"

# ──────────────────────────────────────────────────────────────
# Stage 2 — runtime
# ──────────────────────────────────────────────────────────────
FROM python:3.11-slim AS runtime
ARG ORT_VERSION

# 3a. Add provenance LABELs to stage 2
LABEL model.source="m6-09-assessment" \
    model.framework="ultralytics-yolo26" \
    ort.version="${ORT_VERSION}" \
    maintainer="orkhannuriyev"

# Runtime-only deps: ca-certs for general hygiene; libstdc++6 because the
# ONNX Runtime shared library uses C++ symbols internally
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates libstdc++6 curl \
    && rm -rf /var/lib/apt/lists/*

# Non-root user
RUN useradd --create-home --uid 1001 app

# Copy the validated model from builder
COPY --from=builder --chown=app:app /tmp/model.onnx /home/app/model.onnx

# Copy application source and requirements
COPY requirements.txt /home/app/
COPY src/ /home/app/src/

WORKDIR /home/app

# Install python dependencies
RUN pip install --no-cache-dir -r requirements.txt

# Ensure static directory exists
RUN mkdir -p /home/app/src/static

USER app
EXPOSE 8000

# 3c. Add a HEALTHCHECK for the web server
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
    CMD curl -f http://localhost:8000/ || exit 1

CMD ["uvicorn", "src.main:app", "--host", "0.0.0.0", "--port", "8000"]