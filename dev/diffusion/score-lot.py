"""Paired, single-pass diagnostics. Keep these separate from the sampled houses."""
import argparse
import json
from pathlib import Path
import time

import torch
from lot import HOUSE, MASK, LotModel, corrupt, test_data, transform


def fraction(a, b):
    return a / max(1, b)


def summarize(counts):
    intersection, union, right, occupied, edits, changed, required = counts
    score = {"iou": fraction(intersection, union), "material": fraction(right, occupied)}
    if required:
        score.update(precision=fraction(edits, changed), recall=fraction(edits, required),
                     f1=fraction(2*edits, changed+required))
    return {k: round(v, 6) for k, v in score.items()}


def combine(rows):
    return summarize([sum(column) for column in zip(*rows)])


def counts(model, labels, grids, task):
    noisy, hint, kind, target = corrupt(labels, grids, task)
    mask = noisy == MASK
    predicted = model(noisy, hint, kind).argmax(-1)
    guessed, actual, right = (predicted != 0) & mask, (target != 0) & mask, predicted == target
    changed, expected = (predicted != hint) & mask & (hint != MASK), (target != hint) & mask & (hint != MASK)
    return torch.stack([x.flatten(1).sum(1) for x in
                        (guessed & actual, guessed | actual, right & actual, actual, changed & right,
                         changed, expected)], dim=1).tolist()


@torch.inference_mode()
def evaluate(args):
    torch.set_num_threads(args.threads)
    torch.set_float32_matmul_precision("highest")
    checkpoint = torch.load(args.checkpoint, map_location="cpu", weights_only=True)
    meta = json.loads((args.data / "lot.json").read_text())
    if meta != checkpoint["meta"]:
        raise ValueError("Checkpoint is for a different split")
    model = LotModel(checkpoint.get("size", 0), checkpoint.get("small")).eval()
    model.load_state_dict(checkpoint["model"])
    model.to(memory_format=torch.channels_last_3d)
    test = args.holdout or args.data
    labels, data = test_data(test, meta)
    indices = torch.where(labels == HOUSE)[0]
    if args.limit:
        indices = indices[:args.limit]
    seeds = json.loads((test / "validation.json").read_text())[:len(indices)]
    if len(seeds) != len(indices):
        raise ValueError("House IDs do not line up with the validation file")
    report = {k: checkpoint.get(k) for k in ("parameters", "size", "small", "fresh", "batch", "step", "seed", "ema")}
    report["floor_cycle"] = checkpoint.get("floor_cycle", True)
    if checkpoint.get("stair_weight"):
        report["stair_weight"] = checkpoint["stair_weight"]
    report["orientations"] = checkpoint.get("orientations", 8 if checkpoint.get("fresh") else 2)
    report["seeds"] = [s["seed"] for s in seeds]
    cases = report["counts"] = {}
    scores = report["scores"] = {}
    start = time.monotonic()
    # Each house contributes exactly once in every pose. Keep the seven
    # non-identity poses grouped per house for paired comparisons.
    trials = [("details", "details", range(1))]
    if not args.details:
        trials.extend([("roof", "roof", range(1)), ("wing", "wing", range(1))])
    if not args.native:
        trials.append(("reoriented", "details", range(1, 8)))
    for name, task, poses in trials:
        values = torch.zeros(len(indices), 7, dtype=torch.long)
        for pose in poses:
            for i in range(0, len(indices), args.batch):
                idx = indices[i:i+args.batch]
                grids = data[idx]
                if pose:
                    grids = torch.stack([transform(grid, pose) for grid in grids])
                values[i:i+len(idx)] += torch.tensor(counts(model, labels[idx], grids, task))
        cases[name] = values.tolist()
        scores[name] = combine(cases[name])
        print(name, scores[name], len(indices)*len(poses), "views after", round(time.monotonic()-start, 1), "s", flush=True)
        if not args.holdout and name in checkpoint["validation"] and len(indices) == 384 and checkpoint["step"] == checkpoint["steps"]:
            reference = checkpoint["validation"][name]
            if abs(reference["occupied_iou"]-scores[name]["iou"]) > .0001:
                raise ValueError("Independent scorer disagrees with final validation")
        draft = args.output.with_suffix(".tmp")
        draft.write_text(json.dumps(report, separators=(",", ":"))+"\n")
        draft.replace(args.output)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("data", type=Path)
    parser.add_argument("checkpoint", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--holdout", type=Path, help="Additional compatible test set, independent of training")
    parser.add_argument("--threads", type=int, default=3)
    parser.add_argument("--batch", type=int, default=2)
    parser.add_argument("--details", action="store_true", help="Skip single-pass roof and side diagnostics")
    parser.add_argument("--native", action="store_true", help="Skip the seven held-out orientation trials")
    parser.add_argument("--limit", type=int, default=0, help="Only for checking the scorer on a few cases")
    evaluate(parser.parse_args())
