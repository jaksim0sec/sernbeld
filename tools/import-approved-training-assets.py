"""Import the exact approved training asset archive, without executing archive contents."""
from pathlib import Path
import hashlib
import zipfile

archive = Path("assets/models/weapons/sernbeld_approved_training_assets.zip")
if not archive.exists():
    raise SystemExit("No pending approved training asset archive.")
expected = "28da436c7f3e9480077c3b9e1338ea751ec910a0542d1c484f833f610096348f"
if hashlib.sha256(archive.read_bytes()).hexdigest() != expected:
    raise SystemExit("Archive differs from the approved original.")
names = ["training_sword_v2.glb", "training_greatsword_v3.glb", "training_bow_v3.glb", "training_staff_v3.glb"]
mapping = {"assets/models/weapons/" + n: "assets/models/weapons/" + n for n in names}
for n in ["references/concept.png", "references/sword_comparison.png", "references/v3_preview.png", "references/v3_validation.json", "manifest.json", "README.md"]:
    mapping[n] = "docs/references/training-weapons/" + n.removeprefix("references/")
with zipfile.ZipFile(archive) as z:
    if sorted(z.namelist()) != sorted(mapping):
        raise SystemExit("Unexpected archive members.")
    data = {Path(dst): z.read(src) for src, dst in mapping.items()}
for dst, payload in data.items():
    if dst.exists() and dst.read_bytes() != payload:
        raise SystemExit(f"Refusing to overwrite differing file: {dst}")
for dst, payload in data.items():
    dst.parent.mkdir(parents=True, exist_ok=True)
    dst.write_bytes(payload)
    print(f"{dst}: {hashlib.sha256(payload).hexdigest()}")
archive.unlink()
