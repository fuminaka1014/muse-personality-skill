"""Build a standalone preview page from the skill, using only Python 3."""
from pathlib import Path
import json

root = Path(__file__).resolve().parents[1]
skill = (root / "SKILL.md").read_text(encoding="utf-8")
profiles = [list(map(str.strip, line.strip("|").split("|")))
            for line in skill.splitlines() if line.startswith("| ")][1:]
assert len(profiles) == len({p[0] for p in profiles}) == 8
assert all(len(p) == 5 and all(p) for p in profiles)
data = json.dumps(dict(skill=skill, profiles=profiles),
                  ensure_ascii=False).replace("<", r"\u003c")
template = (root / "tools/preview.html").read_text(encoding="utf-8")
(root / "preview.html").write_text(template.replace("/*DATA*/", data), encoding="utf-8")
