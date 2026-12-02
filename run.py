"""Serve the compiled dashboard and API on one local origin."""
import argparse
import os
from pathlib import Path


def main():
    parser = argparse.ArgumentParser(description="Run StratSight VAL locally")
    parser.add_argument("--port", type=int, default=8077)
    args = parser.parse_args()
    root = Path(__file__).resolve().parent
    os.chdir(root)
    if not (root / "frontend" / "dist" / "index.html").exists():
        parser.error("Frontend not built. Run npm ci and npm run build in frontend first; see README.md.")
    import uvicorn
    print(f"StratSight VAL: http://127.0.0.1:{args.port} · API docs: /docs", flush=True)
    uvicorn.run("backend.main:app", host="127.0.0.1", port=args.port)


if __name__ == "__main__":
    main()
