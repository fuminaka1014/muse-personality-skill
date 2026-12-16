"""Build the offline comparison from the two tables in SKILL.md."""
from pathlib import Path
import json

root = Path(__file__).resolve().parents[1]
skill = (root / "SKILL.md").read_text(encoding="utf-8")


def rows(section, width):
    table = [list(map(str.strip, line.strip("|").split("|")))
             for line in section.splitlines() if line.startswith("| ")][1:]
    assert len(table) == len({row[0] for row in table}) == 8
    assert all(len(row) == width and all(row) for row in table)
    return table


actions = rows(skill.split("<!-- actions -->")[1].split("<!-- /actions -->")[0], 6)
profiles = rows(skill.split("## 8人の返し方")[1], 5)
assert [p[0] for p in profiles] == [a[0] for a in actions]
workshop = json.loads((root / "examples/workshop.json").read_text(encoding="utf-8"))
data = json.dumps(dict(skill=skill, profiles=profiles, actions=actions, workshop=workshop),
                  ensure_ascii=False).replace("<", r"\u003c")
template = (root / "tools/preview.html").read_text(encoding="utf-8")
engine = "\n".join((root / "scripts" / file).read_text(encoding="utf-8")
                   for file in ("language.mjs", "growth.mjs", "personality.mjs"))
engine = "\n".join(line for line in engine.splitlines() if not line.startswith("import "))
logic = engine.replace("export function ", "function ") + "\n" + (root / "tools/dinner.js").read_text(encoding="utf-8")
(root / "preview.html").write_text(template.replace("/*LOGIC*/", logic)
                                 .replace("/*DATA*/", data), encoding="utf-8")
