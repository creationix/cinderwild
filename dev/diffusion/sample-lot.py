"""Generate fixed-seed full-grid EMA samples for the checkpoint review."""
import argparse
import gzip
import json
import math
from pathlib import Path
import subprocess
import time

import torch

from lot import LotModel, MASK, PAIRED, HOUSE, SHAPE, patches, voxels, test_data


def frozen_batches(folder, settings, batch_size):
    """Read frozen masks and 64-bit draws for one batch at a time."""
    count = len(settings["records"])
    cells = math.prod(SHAPE)
    if "drawHashes" not in settings:
        def fixed(name, dtype, width):
            path = folder/(name+".bin")
            if path.stat().st_size != count*cells*width:
                raise ValueError("Incorrect size for " + str(path))
            return torch.from_file(str(path), size=count*cells, dtype=dtype).view(count, *SHAPE)

        frames = fixed("frames", torch.int16, 2)
        draws = fixed("draws", torch.float64, 8)
        for i in range(0, count, batch_size):
            batch = slice(i, i+batch_size)
            yield batch, frames[batch], draws[batch]
        return
    runner = Path(__file__).with_name("lot-draws.mjs")
    with subprocess.Popen(["node", runner, folder/"cases.json"], stdout=subprocess.PIPE) as proc:
        for i in range(0, count, batch_size):
            n = min(batch_size, count-i)
            raw = bytearray(n*cells*10)
            if proc.stdout.readinto(raw) != len(raw):
                raise ValueError("Incomplete fixture stream")
            rows = torch.frombuffer(raw, dtype=torch.uint8).view(n, -1)
            frames = rows[:, :2*cells].view(torch.int16).view(n, *SHAPE)
            draws = rows[:, 2*cells:].view(torch.float64).view(n, *SHAPE)
            yield slice(i, i+n), frames, draws
        if proc.stdout.read(1) or proc.wait():
            raise ValueError("Invalid fixture stream")


@torch.no_grad()
def draw(net, bare, target, frames, draws, mode, args):
    batch = bare.size(0)
    paired = mode == "details"
    kind = torch.full((batch,), PAIRED if paired else HOUSE)
    hint = bare if paired else torch.full_like(bare, MASK)
    known = torch.full_like(bare, MASK)
    if mode == "roof":
        known[:, :12] = target[:, :12]
    elif mode == "wing":
        known[:, :, :, :34] = target[:, :, :, :34]
    tokens = patches(known)
    reserved = tokens != MASK
    hint = patches(hint)
    frames = patches(frames)
    draws = patches(draws)
    for step in range(1, args.passes+1):
        # All neural arithmetic stays in float32. Use the same float64
        # categorical sampler as the workshop on cells for this pass.
        logits = net(tokens, hint, kind)
        reveal = (frames == step) & ~reserved
        scores = logits[reveal].double()
        if len(scores) == 0:
            continue
        scores[:, 0] += (hint[reveal] == 0).double()*args.air if paired else args.air
        weights = ((scores-scores.amax(1, keepdim=True))/args.temperature).exp()
        boundaries = weights.cumsum(1)
        cuts = boundaries[:, -1]*draws[reveal]
        samples = (boundaries[:, :-1] <= cuts[:, None]).sum(1)
        tokens[reveal] = samples
    if (tokens == MASK).any():
        raise ValueError("Unresolved cells")
    return voxels(tokens).byte()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("data", type=Path)
    parser.add_argument("fixtures", type=Path)
    parser.add_argument("checkpoint", type=Path)
    parser.add_argument("out", type=Path)
    parser.add_argument("--holdout", type=Path, help="Additional compatible test set, independent of training")
    parser.add_argument("--batch", type=int, default=2)
    parser.add_argument("--threads", type=int, default=4)
    parser.add_argument("--temperature", type=float, default=.6)
    parser.add_argument("--air", type=float, default=1.)
    parser.add_argument("--tasks", nargs="+", choices=("details", "whole", "roof", "wing"),
                        default=("details", "whole", "roof", "wing"),
                        help="Restrict an experiment to selected tasks. The viewer uses all four.")
    args = parser.parse_args()
    torch.set_num_threads(args.threads)
    torch.set_float32_matmul_precision("highest")
    tic = time.monotonic()
    checkpoint = torch.load(args.checkpoint, map_location="cpu", weights_only=True)
    meta = checkpoint["meta"]
    if meta != json.loads((args.data/"lot.json").read_text()):
        raise ValueError("Wrong validation data")
    model = LotModel(checkpoint.get("size", 0), checkpoint.get("small")).eval()
    model.load_state_dict(checkpoint["model"])
    model = model.to(memory_format=torch.channels_last_3d)
    if any(p.dtype != torch.float32 for p in model.parameters()):
        raise ValueError("These comparisons need float32 weights.")
    settings = json.loads((args.fixtures/"cases.json").read_text())
    args.passes = settings["passes"]
    count = len(settings["records"])
    offset = settings["offset"]
    test = args.holdout or args.data
    _, grid = test_data(test, meta)
    cases = json.loads((test/"validation.json").read_text())[:count]
    if [s["seed"] for s in cases] != [s["seed"] for s in settings["records"]]:
        raise ValueError("Test fixtures and validation records do not match")
    values = grid[offset:offset+count]
    # Keep the full test set packed. Only a minibatch of 64×48×64 grids
    # needs to expand to the int64 indices used by the network.
    bare = (values >> 4).byte()
    target = (values & 15).byte()

    def write_grids(file, grids):
        for chunk in grids.split(args.batch):
            file.write(bytes(chunk.flatten().tolist()))

    args.out.mkdir(parents=True, exist_ok=True)
    if settings.get("generator") in ("invent", "custom"):
        with gzip.open(args.out/"bare.bin.gz", "wb") as file:
            write_grids(file, bare)
    modes = ["original", *args.tasks]
    with gzip.open(args.out/"raw.bin.gz", "wb", compresslevel=2) as file:
        write_grids(file, target)
        for mode in modes[1:]:
            for batch, frames, draws in frozen_batches(args.fixtures, settings, args.batch):
                result = draw(model, bare[batch].long(), target[batch].long(), frames, draws, mode, args)
                write_grids(file, result)
            print(mode, round(time.monotonic()-tic, 1), "seconds", flush=True)
    settings.update(modes=modes, temperature=args.temperature, airBias=args.air,
                    parameters=sum(p.numel() for p in model.parameters()), step=checkpoint["step"],
                    ema=checkpoint.get("ema", .99), data=checkpoint.get("fresh") or "fixed",
                    orientations=checkpoint.get("orientations", 8 if checkpoint.get("fresh") else 2),
                    network=checkpoint.get("small") or str(checkpoint.get("size") or "pilot"))
    if settings["orientations"] == 1 and settings["network"] == "attention":
        settings["network"] = "upright"
    if settings["data"] == "invent-mix-v1":
        settings["network"] = "mixed"
    if settings["data"] == "invent-varied-v1":
        settings["network"] = "mixedv"
    if settings["data"] == "fresh-varied-v1":
        settings["network"] = str(checkpoint["size"])+"v" if checkpoint["size"] else "varied"
    if not checkpoint.get("floor_cycle", True):
        settings["floor_cycle"] = False
        if not checkpoint.get("size"):
            settings["network"] = "neutral" if settings["data"] == "fresh-varied-v1" else "uncued"
    if checkpoint.get("stair_weight"):
        settings["stair_weight"] = checkpoint["stair_weight"]
        settings["network"] = "stairs" if settings["network"] == "varied" else settings["network"]+"-stairs"
    (args.out/"samples.json").write_text(json.dumps(settings, indent=2)+"\n")
    print(settings["parameters"], "parameters, EMA at", settings["step"], "updates")


if __name__ == "__main__":
    main()
