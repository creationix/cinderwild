"""Export the measured-surface denoiser for field.c and compare its logits."""
import argparse
import json
from pathlib import Path
import struct
import torch
from field import SurfaceModel, condition
from weights import floats


def tensors(model):
    for layer in (model.first, model.high, model.down, model.middle, model.low, model.deep1,
                  model.deep2, model.up, model.back, model.refine):
        w = layer.conv.weight.permute(0, 2, 3, 1).flatten(1)
        yield w.reshape(-1, 12, w.size(1)).transpose(1, 2)
        yield layer.conv.bias
        yield layer.condition.weight
        yield layer.norm.weight
        yield layer.norm.bias
    yield model.output.weight
    yield model.output.bias


@torch.inference_mode()
def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("checkpoint", type=Path)
    parser.add_argument("out", type=Path)
    parser.add_argument("--check", type=Path)
    args = parser.parse_args()
    torch.set_num_threads(2)
    torch.manual_seed(17)
    checkpoint = torch.load(args.checkpoint, map_location="cpu", weights_only=True)
    model = SurfaceModel().eval()
    model.load_state_dict(checkpoint["model"])
    data = checkpoint["meta"]
    meta = {key: data[key] for key in ("train", "validation", "tags", "side")}
    meta.update(format="cinderwild-surface-1", step=checkpoint["step"],
                credit="© 3DBAG by tudelft3d and 3DGI · Bayerische Vermessungsverwaltung – www.geodaten.bayern.de",
                sources=["https://docs.3dbag.nl/en/copyright/", "https://geodaten.bayern.de/opengeodata/OpenDataDetail.html?pn=lod2"],
                license="https://creativecommons.org/licenses/by/4.0/",
                changes="Surfaces reoriented, scaled and converted to distance, height and slope grids for training.")
    if "years" in data:
        meta["years"] = data["years"]
        meta["sources"] = meta["sources"][:1]
        meta["credit"] = "© 3DBAG by tudelft3d and 3DGI"
    if "Low Poly City Kit" in data["regions"]:
        kit = next(row for row in data["source"] if row["place"] == "Low Poly City Kit")
        meta["sources"].append(kit["source"])
        meta["credit"] += " · Low Poly City Kit (CC0)"
    if "adaptation" in data:
        meta["adaptation"] = data["adaptation"]
        if data["adaptation"]["draws"][3]:
            for row in data["source"]:
                if row.get("style") == "fantasy" and row["split"] == "train":
                    meta["sources"].append(row["source"])
                    meta["credit"] += " · " + row["place"].removesuffix(" train") + " (CC0)"
    header = json.dumps(meta, separators=(",", ":")).encode()
    header += b" " * (-len(header) % 4)
    args.out.write_bytes(struct.pack("<I", len(header)) + header + b"".join(floats(t) for t in tensors(model)))
    print(meta["step"], "steps,", args.out.stat().st_size, "bytes")
    if args.check:
        args.check.mkdir(parents=True, exist_ok=True)
        # All-zero, noisy, conditioned and unconditioned inputs.
        x = torch.randn(5, 4, 24, 24)
        x[0].zero_()
        tags = torch.randint(2, (5, 12)).float()
        tags[0:2].zero_()
        c = condition(torch.linspace(0, 1, 5), tags)
        y = model(x, c)
        (args.check / "field.bin").write_bytes(floats(x.permute(0, 2, 3, 1)))
        (args.check / "condition.bin").write_bytes(floats(c))
        (args.check / "out.bin").write_bytes(floats(y.permute(0, 2, 3, 1)))


if __name__ == "__main__":
    main()
