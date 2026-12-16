"""Create a local skill archive with an explicit allowlist. No publication."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

root = Path(__file__).resolve().parents[1]
with ZipFile(root / "muse-personality-skill.zip", "w", ZIP_DEFLATED) as archive:
    for name in ("SKILL.md", "LICENSE", "scripts/personality.mjs", "scripts/muse.mjs", "scripts/growth.mjs", "scripts/language.mjs",
                 "examples/workshop.json", "examples/research.json"):
        archive.write(root / name, "muse-personality-skill/" + name)
