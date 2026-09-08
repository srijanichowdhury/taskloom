# ============================================================
# Taskloom Sandbox Image
# Isolated environment for executing LLM-generated code
# Intentionally minimal — no network access, resource-limited
# ============================================================
FROM python:3.11-slim

# Install Node.js for JS execution
RUN apt-get update && apt-get install -y \
    nodejs \
    npm \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Create a non-root user for safety
RUN useradd -m -u 1000 -s /bin/bash sandbox

# Working directory
WORKDIR /sandbox

# Copy the runner script
COPY runner.py /sandbox/runner.py

# Install common Python packages the agent might need
RUN pip install --no-cache-dir requests numpy pandas matplotlib

# Switch to non-root user
USER sandbox

# Default command — runner.py reads from stdin
CMD ["python", "/sandbox/runner.py"]
