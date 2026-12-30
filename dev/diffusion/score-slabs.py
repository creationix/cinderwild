"""Test whether one moved slab controls wall details in an unchanged building."""
import argparse
import gzip
import json
from pathlib import Path

import torch
from lot import HOUSE, MASK, LotModel, corrupt, test_data, voxels


def outcomes(a, b, x, y, at):
    # a and b are the two reference masks. x and y are the predictions.
    # Require a correct decision on *both* versions at the same address.
    changed = at & (a != b)
    return [(changed & (a == x) & (b == y)).sum().item(),
            (changed & (x != a) & (y != b)).sum().item(),
            (changed & x & y).sum().item(), (changed & ~x & ~y).sum().item()]


def measure(hint, target, prediction, wall, glass, beam, bottom, top):
    common = (hint[0] == wall) & (hint[1] == wall)
    a, b = target
    x, y = prediction
    windows = outcomes(a == glass, b == glass, x == glass, y == glass, common)
    rows = torch.zeros_like(common)
    rows[[bottom, top]] = True
    beams = outcomes(a == beam, b == beam, x == beam, y == beam, common & rows)
    # A continuous band of glass at the right height can score well on
    # movement alone. Count all glass on these walls in both shell versions.
    chosen = common & (prediction == glass)
    expected = common & (target == glass)
    panes = [n.sum().item() for n in (chosen & expected, chosen, expected)]
    return {"windows": windows, "beams": beams, "glass": panes}


def summarize(rows, key):
    counts = [sum(values) for values in zip(*(r[key] for r in rows))]
    if key == "glass":
        hits, predicted, needed = counts
        return dict(hits=hits, predicted=predicted, needed=needed,
                    precision=round(hits/max(1, predicted), 6), recall=round(hits/needed, 6),
                    f1=round(2*hits/(predicted+needed), 6))
    return dict(zip(("follow", "reverse", "both", "neither"), counts),
                cells=sum(counts), rate=round(counts[0] / sum(counts), 6))


def sampled_predictions(folder, checkpoint, pattern, cases, data):
    """Read the workshop's unprotected answers in validation order."""
    info = json.loads((folder / "samples.json").read_text())
    if (info["generator"] != pattern or info["modes"] != ["original", "details"]
            or info["data"] != checkpoint["fresh"]
            or any(info[k] != checkpoint[k] for k in ("step", "ema", "parameters"))):
        raise ValueError("Workshop samples do not match this model and task")
    for actual, expected in zip(info["records"], cases, strict=True):
        if any(actual[k] != v for k, v in expected.items()):
            raise ValueError("Workshop samples are in a different order")
    buffer = bytearray(2 * data.numel())
    with gzip.open(folder / "raw.bin.gz", "rb") as f:
        if f.readinto(buffer) != len(buffer) or f.read(1):
            raise ValueError("Incorrect number of sampled grids")
    targets, answers = torch.frombuffer(buffer, dtype=torch.uint8).reshape(2, *data.shape)
    if not torch.equal(targets, data & 15) or answers.max().item() >= MASK:
        raise ValueError("Incorrect targets or invalid sampled blocks")
    settings = {k: info[k] for k in ("sampler", "passes", "temperature", "airBias")}
    return answers, settings


@torch.inference_mode()
def evaluate(args):
    torch.set_num_threads(args.threads)
    torch.set_float32_matmul_precision("highest")
    checkpoint = torch.load(args.checkpoint, map_location="cpu", weights_only=True)
    labels, data = test_data(args.data, checkpoint["meta"])
    cases = json.loads((args.data / "validation.json").read_text())
    pattern = json.loads((args.data / "lot.json").read_text())["generator"]
    assert pattern in ("slabs", "upper-slabs")
    upper = pattern == "upper-slabs"
    bottom, top = (12, 14) if upper else (5, 8)
    roles = checkpoint["meta"]["materials"]
    wall, glass, beam, plank = [roles.index(r) for r in ("quartz", "glass", "oakLog", "oakPlanks")]
    assert len(cases) == len(labels) and not len(cases) % 2 and (labels == HOUSE).all()
    result = {k: checkpoint[k] for k in ("step", "parameters", "ema", "seed", "fresh")}
    if args.samples:
        answers, result["sampling"] = sampled_predictions(args.samples, checkpoint, pattern, cases, data)
    else:
        net = LotModel(checkpoint["size"], checkpoint["small"]).eval()
        net.load_state_dict(checkpoint["model"])
        net.to(memory_format=torch.channels_last_3d)
    rows, examples = [], []
    for i in range(0, len(cases), 2):
        low, high = cases[i:i+2]
        assert low["seed"] == high["seed"]
        if upper:
            assert low["levels"] == [0, 7, 12, 18] and high["levels"] == [0, 7, 14, 18]
        else:
            assert low["levels"][:3] == [0, 5, 12] and high["levels"] == [0, 8, *low["levels"][2:]]
        noisy, hint, kind, target = corrupt(labels[i:i+2], data[i:i+2], "details")
        assert (noisy == MASK).all() and kind[0] == kind[1]
        # Verify the exact intervention using the model's input tensor.
        shell = voxels(hint)
        shift = shell[0, bottom] == plank
        shifted = shell[0].clone()
        assert shift.any() and (shifted[top][shift] == 0).all()
        shifted[bottom][shift], shifted[top][shift] = 0, plank
        assert torch.equal(shifted, shell[1])
        prediction = answers[i:i+2] if args.samples else voxels(net(noisy, hint, kind).argmax(-1))
        actual = voxels(target)
        rows.append(dict(seed=low["seed"], **measure(shell, actual, prediction, wall, glass, beam, bottom, top)))
        if i == 0:
            # Extract both rear elevations from the real grids, without cleanup.
            z, x = torch.where(shell[0, 1] == wall)
            back = int(z.min())
            left, right = int(x[z == back].min()), int(x[z == back].max())
            for n, case in enumerate((low, high)):
                def crop(grid):
                    return grid[n, :case["levels"][-1]+1, back, left:right+1].flip(0).tolist()
                examples.append(dict(seed=case["seed"], levels=case["levels"],
                                     original=crop(actual), predicted=crop(prediction)))
    assert len({row["seed"] for row in rows}) == len(rows)
    result["totals"] = {k: summarize(rows, k) for k in ("windows", "beams", "glass")}
    print(args.checkpoint, len(rows), result["totals"], flush=True)
    args.output.write_text(json.dumps(dict(**result, examples=examples, rows=rows))+"\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("data", type=Path)
    parser.add_argument("checkpoint", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--threads", type=int, default=2)
    parser.add_argument("--samples", type=Path, help="Sample directory from sample-samplers.mjs --live-details")
    evaluate(parser.parse_args())
