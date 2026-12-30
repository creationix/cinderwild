"""Project complete CC0 medieval buildings to position-free roof polygons.

Input conventions are specific to the named packs. Read geometry only.
Choose one colour per design and exclude kits, loose props and tower bases.
"""
import argparse
import gzip
from hashlib import sha256
import json
import math
from pathlib import Path
from struct import iter_unpack, unpack_from
from zipfile import ZipFile

CC0 = "https://creativecommons.org/publicdomain/zero/1.0/"
KAY = ("archeryrange", "barracks", "blacksmith", "castle", "church", "home_A",
       "home_B", "lumbermill", "market", "tavern", "watermill")
VILLAGE = ("Bell Tower", "Blacksmith", "Fantasy Barracks", "Fantasy House-BH2XHWUNmF",
           "Fantasy House-dcPho4SUA3", "Fantasy House", "Fantasy Inn",
           "Fantasy Sawmill", "Fantasy Stable", "Mill")
VOXEL = ("House_1", "House_2", "House_3", "Shop_Closed", "Shop_Simple",
         "Kiosk", "Tower_Complex", "Tower_Simple")


def obj(path):
    points = []
    for line in path.read_text().splitlines():
        if line.startswith("v "):
            x, y, z = map(float, line.split()[1:])
            points.append((x, z, y))
        elif line.startswith("f "):
            indices = [int(p.split("/")[0]) for p in line.split()[1:]]
            if min(indices) < 1 or max(indices) > len(points):
                raise ValueError("Unexpected OBJ face")
            for i in range(1, len(indices)-1):
                yield [points[indices[j]-1] for j in (0, i, i+1)]


def village(data):
    signature, version, length, size, tag = unpack_from("<4sIII4s", data)
    start = 20+size
    if (signature, version, length, tag) != (b"glTF", 2, len(data), b"JSON"):
        raise ValueError("Unexpected GLB header")
    doc = json.loads(data[20:start])
    count, token = unpack_from("<I4s", data, start)
    start += 8
    if token != b"BIN\0" or start+count != length or len(doc["buffers"]) != 1:
        raise ValueError("Expected one embedded geometry buffer")
    # A uniform scale and a rotation of -90 degrees around X make the
    # source mesh's Z coordinate vertical. Ignore the mill's spinning blades.
    node = doc["nodes"][1]
    if node["mesh"] != 0 or node["scale"] != [100]*3 or any(
            abs(a-b) > 1e-5 for a, b in zip(node["rotation"], (-2**-.5, 0, 0, 2**-.5))):
        raise ValueError("Unexpected model axes")

    def values(index, expected):
        a = doc["accessors"][index]
        v = doc["bufferViews"][a["bufferView"]]
        if v.get("byteStride") or v["buffer"] or "sparse" in a or a["type"] != expected:
            raise ValueError("Unexpected GLB accessor")
        fmt, size = {5123: ("<H", 2), 5125: ("<I", 4), 5126: ("<fff", 12)}[a["componentType"]]
        if (expected == "VEC3") != (size == 12):
            raise ValueError("Wrong geometry encoding")
        begin = start+v.get("byteOffset", 0)+a.get("byteOffset", 0)
        end = begin+size*a["count"]
        if begin < start or end > length or end > start+v.get("byteOffset", 0)+v["byteLength"]:
            raise ValueError("Invalid geometry range")
        return list(iter_unpack(fmt, data[begin:end]))

    for part in doc["meshes"][0]["primitives"]:
        if part.get("mode", 4) != 4:
            raise ValueError("Expected triangles")
        points = values(part["attributes"]["POSITION"], "VEC3")
        indices = values(part["indices"], "SCALAR")
        for i in range(0, len(indices), 3):
            yield [points[indices[i+d][0]] for d in range(3)]


def project(faces):
    points = [p for face in faces for p in face]
    bounds = [(min(axis), max(axis)) for axis in zip(*points)]
    w, d, h = [b-a for a, b in bounds]
    # Preserve pitch and aspect ratio while leaving room in a 24x24 tile.
    scale = min(18/max(w, d), 19/h)
    floor, top = [], []
    for face in faces:
        tri = [(round(x*scale, 4), round(z*scale, 4), round((y-bounds[2][0])*scale, 4))
               for x, z, y in face]
        (a, b, c), (e, f, g), (i, j, k) = tri
        area = abs((e-a)*(j-b)-(i-a)*(f-b))
        if area < .0001 or min(c, g, k) < max(1.2, h*scale*.2):
            continue
        # Ignore near-vertical trim and landscaping. The field rasterizer
        # selects the highest surface at each position in the footprint.
        if math.hypot((g-c)*(j-b)-(k-c)*(f-b), (e-a)*(k-c)-(i-a)*(g-c)) > 2.5*area:
            continue
        floor.append([[(x, z, 0) for x, z, _ in tri]])
        top.append([tri])
    if not top:
        raise ValueError("No usable upper surfaces")
    return [floor, top]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("kay", type=Path, help="KayKit Assets/obj/buildings/blue")
    parser.add_argument("village", type=Path, help="Quaternius Medieval Village Pack GLB zip from Poly Pizza")
    parser.add_argument("out", type=Path)
    parser.add_argument("--voxel", type=Path, help="Folder with Felix Muñoz's eight whole OBJ models")
    args = parser.parse_args()
    args.out.mkdir(exist_ok=True, parents=True)
    manifest = {}

    def pack(key, place, source, files, read, withheld, voxel=False):
        # Split designs before extracting polygons or augmenting.
        for split in ("train", "validation"):
            rows = []
            names = []
            digest = sha256()
            for name in files:
                if (name in withheld) != (split == "validation"):
                    continue
                faces, data = read(name)
                digest.update(data)
                rows.append(json.dumps(project(list(faces)), separators=(",", ":"), allow_nan=False))
                names.append(name)
            id = key+"-"+split
            file = id+".jsonl.gz"
            with gzip.open(args.out / file, "wt") as output:
                output.write("\n".join(rows)+"\n")
            manifest[id] = dict(place=place+" "+split, source=source, licence=CC0, file=file, split=split,
                                names=names, count=len(names), sha256=digest.hexdigest(), style="fantasy",
                                voxel=voxel, changes="Upper faces and approximate footprint, centred and rescaled.")
            print(place, split, len(names), digest.hexdigest())

    def kay(name):
        path = args.kay / ("building_"+name+"_blue.obj")
        return obj(path), path.read_bytes()

    pack("kay", "KayKit Medieval Hexagon Pack",
         "https://github.com/KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0/tree/84fa4e91af6a88989be7c99e0891cede11f2ca38",
         KAY, kay, {"barracks", "tavern"})
    with ZipFile(args.village) as archive:
        def poly(name):
            info = archive.getinfo(name+".glb")
            if info.file_size > 4*1024*1024:
                raise ValueError("Unexpected asset size")
            data = archive.read(info)
            return village(data), data

        pack("village", "Quaternius Medieval Village Pack",
             "https://poly.pizza/bundle/Medieval-Village-Pack-NsHhjhlrfY", VILLAGE, poly,
             {"Fantasy Stable", "Fantasy House"})
    if args.voxel:
        def item(name):
            path = args.voxel / (name+".obj")
            return obj(path), path.read_bytes()

        pack("felix", "Medieval Voxel Assets by Felix Muñoz",
             "https://felixstrefter.itch.io/medieval-voxel-assets", VOXEL, item, {"House_3"}, voxel=True)
    (args.out / "manifest.json").write_text(json.dumps(manifest, indent=2)+"\n")


if __name__ == "__main__":
    main()
