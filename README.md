
## Static version (2026-10-31)

The site is now plain static files: `python build_static.py` (pandas + openpyxl) turns the PKW
spreadsheet into `static/data.json`, and `static/` is served by nginx (`docker compose up -d`).
The Streamlit app (`app.py`) and the Fly.io gateway (`docker-compose.flyio.yml`) are kept for reference.
