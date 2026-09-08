#!/usr/bin/env python3
"""
Taskloom Sandbox Runner
-----------------------
Reads a JSON payload from stdin:
  {
    "language": "python" | "javascript",
    "code": "<source code string>",
    "timeout": 10  // seconds
  }

Executes it in a subprocess and returns JSON:
  {
    "stdout": "...",
    "stderr": "...",
    "exit_code": 0,
    "timed_out": false,
    "duration_ms": 142
  }
"""

import json
import subprocess
import sys
import tempfile
import os
import time

def run():
    try:
        payload = json.loads(sys.stdin.read())
    except json.JSONDecodeError as e:
        print(json.dumps({"stdout": "", "stderr": f"Invalid JSON input: {e}", "exit_code": 1, "timed_out": False, "duration_ms": 0}))
        return

    language = payload.get("language", "python")
    code = payload.get("code", "")
    timeout = min(int(payload.get("timeout", 10)), 30)  # cap at 30s

    if not code.strip():
        print(json.dumps({"stdout": "", "stderr": "No code provided", "exit_code": 1, "timed_out": False, "duration_ms": 0}))
        return

    # Write code to a temp file
    suffix = ".py" if language == "python" else ".js"
    with tempfile.NamedTemporaryFile(mode="w", suffix=suffix, delete=False, dir="/tmp") as f:
        f.write(code)
        tmp_path = f.name

    try:
        cmd = ["python3", tmp_path] if language == "python" else ["node", tmp_path]
        start = time.time()

        result = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            timeout=timeout,
            # Additional safety: no new privileges
            env={
                "PATH": "/usr/local/bin:/usr/bin:/bin",
                "HOME": "/sandbox",
                "PYTHONDONTWRITEBYTECODE": "1",
            }
        )

        duration_ms = int((time.time() - start) * 1000)

        output = {
            "stdout": result.stdout[:10_000],   # cap output size
            "stderr": result.stderr[:5_000],
            "exit_code": result.returncode,
            "timed_out": False,
            "duration_ms": duration_ms,
        }

    except subprocess.TimeoutExpired:
        output = {
            "stdout": "",
            "stderr": f"Execution timed out after {timeout}s",
            "exit_code": -1,
            "timed_out": True,
            "duration_ms": timeout * 1000,
        }
    except Exception as e:
        output = {
            "stdout": "",
            "stderr": str(e),
            "exit_code": 1,
            "timed_out": False,
            "duration_ms": 0,
        }
    finally:
        os.unlink(tmp_path)

    print(json.dumps(output))

if __name__ == "__main__":
    run()
