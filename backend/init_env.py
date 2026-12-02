from pathlib import Path
import secrets
p = Path(__file__).resolve().parent / ".env"
if p.exists():
    print(".env already exists; preserved.")
else:
    with p.open("x", encoding="utf-8") as f:
        f.write("APP_ENV=development\nJWT_SECRET_KEY=" + secrets.token_urlsafe(48) + "\n")
    print(".env created.")
