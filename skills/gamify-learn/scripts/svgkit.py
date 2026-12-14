"""Forwards to visual-learn/scripts/svgkit.py, so course scripts that import svgkit from here keep working."""
import os
import visual
exec(compile(open(os.path.join(visual.ROOT, "scripts", "svgkit.py"), encoding="utf-8").read(), "svgkit.py", "exec"))
