"""Makes the visual-learn scripts (figures and the browser helper) importable from gamify-learn.

They sit next to this skill in the repository and in the plugin, and inside it in gamify-learn.skill."""
import os
import sys

_HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = next((os.path.normpath(p) for p in (os.path.join(_HERE, "..", "visual-learn"), os.path.join(_HERE, "..", "..", "visual-learn"))
             if os.path.isdir(p)), None)
if not ROOT:
    sys.exit("The visual-learn skill is missing. Copy skills/visual-learn next to skills/gamify-learn, or install gamify-learn.skill.")
sys.path.append(os.path.join(ROOT, "scripts"))
