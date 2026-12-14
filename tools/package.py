#!/usr/bin/env python3
"""Build dist/gamify-learn.skill, one zip for apps that take a single skill: gamify-learn with visual-learn inside it.
Such apps expect exactly one SKILL.md, so visual-learn's becomes GUIDE.md there and the paths are adjusted."""
import os
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "dist", "gamify-learn.skill")
os.makedirs(os.path.dirname(OUT), exist_ok=True)
with zipfile.ZipFile(OUT, "w", zipfile.ZIP_DEFLATED) as z:
    for skill, dest in (("gamify-learn", "gamify-learn"), ("visual-learn", "gamify-learn/visual-learn")):
        src = os.path.join(ROOT, "skills", skill)
        for r, dirs, files in os.walk(src):
            dirs[:] = [d for d in dirs if d != "__pycache__"]
            for f in sorted(files):
                with open(os.path.join(r, f), "rb") as fh:
                    data = fh.read()
                name = os.path.relpath(os.path.join(r, f), src).replace("\\", "/")
                if f.endswith(".md"):
                    data = data.replace(b"visual-learn/SKILL.md", b"visual-learn/GUIDE.md").replace(b"../visual-learn/", b"visual-learn/")
                z.writestr(f"{dest}/{'GUIDE.md' if (skill, name) == ('visual-learn', 'SKILL.md') else name}", data)
    names = z.namelist()
assert sum(n.endswith("SKILL.md") for n in names) == 1
print(f"wrote {OUT}  ({len(names)} files, {os.path.getsize(OUT) // 1024} KB)")
