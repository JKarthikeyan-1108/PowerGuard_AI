---
title: PowerGuard AI Engine
emoji: ⚡
colorFrom: green
colorTo: slate
sdk: docker
app_port: 7860
pinned: false
---

# PowerGuard AI Engine (FastAPI + scikit-learn)

FastAPI inference service providing electricity theft detection (Isolation Forest + StandardScaler), consumption cycle projection, bill forecasting, demand regression, and consumer clustering for **PowerGuard AI**.

## Hugging Face Spaces Deployment

This directory (`apps/ai`) is ready to deploy as a Docker Space on Hugging Face Spaces:

- **SDK**: Docker (`sdk: docker`)
- **Container Port**: `7860` (`app_port: 7860`, bound to `0.0.0.0:7860`)
- **Entrypoint**: `uvicorn app.main:app --host 0.0.0.0 --port 7860`
- **Healthcheck**: `GET /health` -> HTTP `200` (`{"status": "ok", "service": "powerguard-ai-platform"}`)
- **Dependencies**: Uses lean inference packages in `requirements-serving.txt` and loads `trained_models/isolation_forest_v1.0.joblib` and `trained_models/scaler_v1.0.joblib` cleanly as UID `1000`.

If deploying from this monorepo by pushing only the `apps/ai` subfolder to your Hugging Face Space Git remote:

```bash
git subtree split --prefix=apps/ai -b hf-ai-space
git push <hf-space-remote> hf-ai-space:main
```
