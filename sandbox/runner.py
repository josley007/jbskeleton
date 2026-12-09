"""Wire adapter inside the disposable container. Its entire output is untrusted."""
import base64
import json
import os
from pathlib import Path
import stat
import subprocess
import sys

root = Path("/workspace")
packet = json.load(sys.stdin)
for item in packet["files"]:
    name = item["name"]
    if Path(name).name != name or name in ("", ".", ".."):
        raise ValueError("invalid file name")
    (root / name).write_bytes(base64.b64decode(item["data"], validate=True))
with open("/tmp/session-output", "wb") as output:
    result = subprocess.run([sys.executable, "-I", "-B", "-c", packet["code"]],
                            cwd=root, stdout=output, stderr=subprocess.STDOUT, timeout=20)
with open("/tmp/session-output", "rb") as output:
    log = output.read(8192).decode("utf-8", "replace")
files = []
total = 0
if result.returncode == 0:
    for path in sorted(root.iterdir()):
        info = path.lstat()
        if not stat.S_ISREG(info.st_mode):
            raise ValueError("workspace accepts regular files only")
        total += info.st_size
        if total > 4 * 1024 * 1024 or len(files) >= 32:
            raise ValueError("workspace quota exceeded")
        fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
        with os.fdopen(fd, "rb") as source:
            data = source.read(info.st_size + 1)
        if len(data) != info.st_size:
            raise ValueError("file changed during export")
        files.append({"name": path.name, "data": base64.b64encode(data).decode("ascii")})
print(json.dumps({"ok": result.returncode == 0, "log": log, "files": files}))
