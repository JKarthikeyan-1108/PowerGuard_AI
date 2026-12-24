FROM python:3.12-slim

# Hugging Face Spaces runs containers as non-root UID 1000
RUN useradd -m -u 1000 user

ENV HOME=/home/user \
    PATH=/home/user/.local/bin:$PATH \
    PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PORT=7860

WORKDIR /home/user/app

COPY --chown=user:user requirements-serving.txt ./requirements-serving.txt
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir -r requirements-serving.txt

COPY --chown=user:user app ./app
COPY --chown=user:user trained_models ./trained_models

RUN chown -R user:user /home/user/app

USER user

EXPOSE 7860

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "7860"]
