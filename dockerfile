# Dockerfile for ai_mcp_service
FROM python:3.11-slim

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY ai_mcp_service.py .

ENV PYTHONUNBUFFERED=1
EXPOSE 8443

# Default command: run uvicorn on port 8443
CMD ["uvicorn", "ai_mcp_service:app", "--host", "0.0.0.0", "--port", "8443", "--proxy-headers"]
