"""Check and apply GitHub builds after confirmation in the GTK window."""
import hashlib
import io
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tarfile
import tempfile
import urllib.request

ROOT = Path(__file__).resolve().parent
BASE = "https://raw.githubusercontent.com/shashank4066/Music/main/downloads/"
DEB = ROOT == Path("/usr/share/music")
ASSET = "Music-Linux-amd64.deb" if DEB else "Music-Linux-x64.tar.gz"


def fetch(name, limit):
    with urllib.request.urlopen(BASE + name, timeout=30) as response:
        data = response.read(limit + 1)
        if len(data) > limit or not response.url.startswith("https://"):
            raise ValueError("Invalid update response")
        return data


def portable(data, build):
    with tempfile.TemporaryDirectory(dir=ROOT) as folder:
        stage = Path(folder)
        with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as archive:
            total = 0
            for member in archive:
                if member.isdir():
                    continue
                rel = Path(member.name).relative_to("Music-Linux-x64")
                if not member.isfile() or ".." in rel.parts or len(rel.parts)>2:
                    raise ValueError("Unexpected archive entry")
                if str(rel) not in ("Music", "README.txt", "update.py", "build.txt") and rel.parent != Path("docs"):
                    raise ValueError("Unexpected update file")
                total += member.size
                if total > 32000000:
                    raise ValueError("Update too large")
                target = stage / rel
                target.parent.mkdir(exist_ok=True)
                with target.open("xb") as out:
                    shutil.copyfileobj(archive.extractfile(member), out)
        if int((stage/"build.txt").read_text()) != build or not (stage/"docs/index.html").is_file():
            raise ValueError("Incomplete update")
        (stage/"Music").chmod(0o755)
        backup = stage/"backup"
        backup.mkdir()
        changed = []
        try:
            for name in ("docs", "update.py", "Music", "build.txt"):
                os.replace(ROOT/name, backup/name)
                changed.append(name)
                os.replace(stage/name, ROOT/name)
        except Exception:
            for name in reversed(changed):
                if (ROOT/name).exists():
                    os.replace(ROOT/name, stage/name)
                os.replace(backup/name, ROOT/name)
            raise


def main():
    update = json.loads(fetch("update.json", 8192))
    build = int(update["build"])
    if build <= int((ROOT/"build.txt").read_text()):
        print("current")
        return
    if sys.argv[1] != str(build):
        print(build)
        return
    data = fetch(ASSET, 16000000)
    if hashlib.sha256(data).hexdigest() != update["hashes"][ASSET]:
        raise ValueError("Download verification failed")
    if DEB:
        with tempfile.TemporaryDirectory() as folder:
            package = Path(folder)/ASSET
            package.write_bytes(data)
            subprocess.run(["/usr/bin/pkexec", "/usr/bin/dpkg", "--install", str(package)], check=True)
    else:
        portable(data, build)
    print("installed")


if __name__ == "__main__":
    main()
