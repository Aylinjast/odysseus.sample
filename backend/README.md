# Odysseus Backend — Step 1 (FastAPI + Neon PostgreSQL)

## Quick Start (PowerShell)
```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
uvicorn app.main:app --reload --port 8000
```

Open:
- Health check: http://localhost:8000/api/v1/health
- Swagger Docs: http://localhost:8000/docs
