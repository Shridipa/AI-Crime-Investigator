from __future__ import annotations

import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent
API_URL = "http://127.0.0.1:8000/health"


def wait_for_api(process: subprocess.Popen[bytes], timeout: float = 30.0) -> bool:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if process.poll() is not None:
            return False
        try:
            with urllib.request.urlopen(API_URL, timeout=1) as response:
                if response.status == 200:
                    print("FastAPI health check passed.")
                    return True
        except (urllib.error.URLError, TimeoutError, OSError):
            time.sleep(0.5)
    return False


def main() -> int:
    npm = shutil.which("npm") or shutil.which("npm.cmd")
    if not npm:
        print("npm was not found. Install Node.js and npm, then try again.", file=sys.stderr)
        return 1

    try:
        import uvicorn  # noqa: F401
    except ImportError:
        print(
            'FastAPI dependencies are missing. Run: python -m pip install -e "backend[dev]"',
            file=sys.stderr,
        )
        return 1

    api = subprocess.Popen(
        [
            sys.executable,
            "-m",
            "uvicorn",
            "backend.app:app",
            "--reload",
            "--host",
            "127.0.0.1",
            "--port",
            "8000",
        ],
        cwd=ROOT,
    )
    frontend: subprocess.Popen[bytes] | None = None
    try:
        print("Starting FastAPI and waiting for its /health endpoint...")
        if not wait_for_api(api):
            print(
                "FastAPI did not become healthy. Check the Python error above and confirm port 8000 is free.",
                file=sys.stderr,
            )
            return 1

        print("Starting the React/Vite frontend...")
        frontend = subprocess.Popen(["npm", "run", "dev"], cwd=ROOT)
        while api.poll() is None and frontend.poll() is None:
            time.sleep(0.25)
        return frontend.returncode or api.returncode or 0
    except KeyboardInterrupt:
        print("\nStopping the frontend and FastAPI...")
        return 0
    finally:
        for process in (frontend, api):
            if process is not None and process.poll() is None:
                process.terminate()
        for process in (frontend, api):
            if process is not None:
                try:
                    process.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    process.kill()


if __name__ == "__main__":
    raise SystemExit(main())
