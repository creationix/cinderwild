"""Stream public LoD2 buildings into local, position-free roof and ground polygons."""
import argparse
import gzip
import hashlib
import json
from pathlib import Path
import tempfile
import time
import urllib.request
import xml.etree.ElementTree as ET

HOME = "https://geodaten.bayern.de/opengeodata/OpenDataDetail.html?pn=lod2"
INDEX = "https://geodaten.bayern.de/odd/a/lod2/citygml/meta/metalink/09.meta4"
CREDIT = "Bayerische Vermessungsverwaltung – www.geodaten.bayern.de"


def stream(url):
    request = urllib.request.Request(url, headers={"User-Agent": "Cinderwild building research (cinderwild.com)"})
    return urllib.request.urlopen(request, timeout=90)


def extract(building):
    faces = []
    origin = None
    for kind in ("GroundSurface", "RoofSurface"):
        surfaces = []
        for face in building.findall(".//{*}" + kind):
            for polygon in face.findall(".//{*}Polygon"):
                rings = []
                for line in polygon.findall(".//{*}posList"):
                    numbers = [float(v) for v in line.text.split()]
                    if len(numbers) % 3:
                        raise ValueError("Expected 3D coordinates")
                    origin = origin or numbers[:3]
                    points = [[round(numbers[i+j]-origin[j], 3) for j in range(3)]
                              for i in range(0, len(numbers), 3)]
                    if points and points[0] == points[-1]:
                        points.pop()
                    if len(points) >= 3:
                        rings.append(points)
                if rings:
                    surfaces.append(rings)
        if not surfaces:
            return None
        faces.append(surfaces)
    return faces


def convert(source, output):
    count = 0
    with gzip.open(output, "wt", compresslevel=5) as dest:
        for _, element in ET.iterparse(source, events=("end",)):
            if element.tag.endswith("}Building"):
                faces = extract(element)
                if faces:
                    dest.write(json.dumps(faces, separators=(",", ":"), allow_nan=False) + "\n")
                    count += 1
                element.clear()
    return count


def acquire(folder, tile, checksum):
    # Check the original GML against the publisher's SHA-256 before use.
    # Only the reduced polygons persist. A re-run reuses completed tiles.
    cached = folder / (tile + ".gml.gz")
    with tempfile.TemporaryFile(dir=folder) as data:
        for attempt in range(3):
            url = f"https://download{1 + attempt%2}.bayernwolke.de/a/lod2/citygml/{tile}.gml"
            try:
                print("Reading", tile, "attempt", attempt+1, flush=True)
                data.seek(0)
                data.truncate()
                digest = hashlib.sha256()
                with gzip.open(cached, "rb") if not attempt and cached.is_file() else stream(url) as response:
                    while chunk := response.read(262144):
                        data.write(chunk)
                        digest.update(chunk)
                if digest.hexdigest() != checksum:
                    raise ValueError("Checksum mismatch for " + tile + ". Check the current tile index.")
                break
            except (OSError, EOFError, ValueError) as exc:
                print(str(exc), flush=True)
                if attempt == 2:
                    raise
                time.sleep(3)
        data.seek(0)
        tmp = folder / (tile + ".partial")
        count = convert(data, tmp)
        if not count:
            raise ValueError("No usable buildings in " + tile)
        tmp.replace(folder / (tile + ".jsonl.gz"))
        return count


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("out", type=Path)
    parser.add_argument("--tiles", type=Path, default=Path(__file__).with_name("bavaria.json"))
    parser.add_argument("--limit", type=int)
    args = parser.parse_args()
    args.out.mkdir(exist_ok=True, parents=True)
    catalog = args.out / "bavaria.meta4"
    if not catalog.exists():
        with stream(INDEX) as src:
            payload = src.read()
            ET.fromstring(payload)
            catalog.write_bytes(payload)
    index = ET.parse(catalog)
    hashes = {e.get("name"): e.findtext("{*}hash") for e in index.findall("{*}file")}
    manifest = args.out / "manifest.json"
    saved = json.loads(manifest.read_text()) if manifest.exists() else {}
    for tile, place, split in json.loads(args.tiles.read_text())[:args.limit]:
        digest = hashes[tile + ".gml"]
        name = tile + ".jsonl.gz"
        if (args.out/name).exists() and saved.get(tile, {}).get("sha256") == digest:
            continue
        count = acquire(args.out, tile, digest)
        saved[tile] = dict(file=name, count=count, place=place, split=split,
                           source=HOME, credit=CREDIT, licence="https://creativecommons.org/licenses/by/4.0/",
                           published=index.findtext("{*}published"), sha256=digest)
        target = manifest.with_suffix(".tmp")
        target.write_text(json.dumps(saved, indent=2, ensure_ascii=False) + "\n")
        target.replace(manifest)
        print(place, split, count, "buildings", flush=True)
        time.sleep(1)
    print(sum(row["count"] for row in saved.values()), "buildings in", len(saved), "tiles")


if __name__ == "__main__":
    main()
