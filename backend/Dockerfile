# ===== Build Stage =====
FROM python:3.11-slim AS builder

WORKDIR /app

# Install system dependencies
RUN apt-get update && \
    apt-get install -y --no-install-recommends gcc && \
    rm -rf /var/lib/apt/lists/*

# Install Python dependencies
COPY requirements.txt .
RUN pip install --no-cache-dir --prefix=/install -r requirements.txt

# ===== Runtime Stage =====
FROM python:3.11-slim

WORKDIR /app

# libgomp1 is required by ctranslate2 (faster-whisper) at runtime;
# fonts-liberation provides the Unicode TTF used by the summary PDF.
RUN apt-get update && \
    apt-get install -y --no-install-recommends libgomp1 fonts-liberation && \
    rm -rf /var/lib/apt/lists/*

# Copy installed packages
COPY --from=builder /install /usr/local

# Copy application code
COPY . .

# Model cache and data directories (mount volumes for persistence).
ENV HF_HOME=/app/models \
    PYTHONUNBUFFERED=1
RUN mkdir -p /app/data /app/models

# Expose port
EXPOSE 8000

# Health check
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/health')" || exit 1

# Run with uvicorn
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
