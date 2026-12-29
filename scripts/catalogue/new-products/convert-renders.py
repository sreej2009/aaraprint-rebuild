"""Convert the owner-approved Blender renders of the new calendar and standee products to WebP.

Reads the Blender project read-only, checks every source PNG against its SHA256SUMS.txt, and writes
transparent WebP files to public/product-images/, where the catalogue entries of these products
(products.json) use them. Run from the repository root:

    python scripts/catalogue/new-products/convert-renders.py ../aaraprint-3d-lab/product-images/calendar-award-models
"""
import hashlib
import json
import sys
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent
LIMIT = 160 * 1024  # the same weight limit as the site's listing pictures


def sums(folder: Path) -> dict[str, str]:
    out = {}
    for line in (folder / 'SHA256SUMS.txt').read_text(encoding='utf-8').splitlines():
        if line.strip():
            digest, name = line.split(maxsplit=1)
            out[name.lstrip('*').replace('\\', '/')] = digest.lower()
    return out


def main(models: Path) -> None:
    assets = json.loads((HERE / 'assets.json').read_text(encoding='utf-8'))
    for entry in assets['assets']:
        if not entry['integrate']:
            continue
        folder = models / entry['folder']
        known = sums(folder)
        for render in entry['renders']:
            source = folder / render['source']
            digest = hashlib.sha256(source.read_bytes()).hexdigest()
            if known.get(render['source']) != digest or render['sha256'] != digest:
                raise SystemExit(f'{entry["id"]}: {render["source"]} does not match its checksum')
            target = HERE.parents[2] / 'public' / 'product-images' / render['webp']
            with Image.open(source) as image:
                image = image.convert('RGBA')
                for quality in (86, 80, 74, 68):
                    image.save(target, 'WEBP', quality=quality, method=6, alpha_quality=90)
                    if target.stat().st_size < LIMIT:
                        break
            size = target.stat().st_size
            if size >= LIMIT:
                raise SystemExit(f'{target.name} is {size} bytes, over {LIMIT}')
            print(f'{entry["id"]}  {render["source"]} -> public/product-images/{render["webp"]}  {size // 1024} KB')


if __name__ == '__main__':
    main(Path(sys.argv[1]).resolve())
