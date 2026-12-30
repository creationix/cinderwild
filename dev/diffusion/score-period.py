"""Check matched surface models on exactly the same validation examples and noise."""
import argparse
import json
from pathlib import Path

import torch
from field import SurfaceModel, examples, schedule, condition


@torch.inference_mode()
def compare(args):
    torch.set_num_threads(args.threads)
    meta = json.loads((args.data / "field.json").read_text())
    x, labels = examples(args.data, "validation")
    groups = torch.frombuffer(bytearray((args.data / "validation-groups.bin").read_bytes()), dtype=torch.uint8)
    if len(x) != len(groups) or len(x) != meta["validation"]:
        raise ValueError("Wrong validation split")
    groups = torch.nn.functional.one_hot(groups.long(), 4).float()
    data = {}
    for path in args.checkpoints:
        sample = torch.load(path, map_location="cpu", weights_only=True)
        model = SurfaceModel().eval().to(memory_format=torch.channels_last)
        if sample["meta"]["tags"] != meta["tags"]:
            raise ValueError("Expected matching tags")
        model.load_state_dict(sample["model"])
        sums = torch.zeros((4, 5), dtype=torch.float64)
        rng = torch.Generator().manual_seed(91)
        for index in range(0, len(x), 32):
            s = slice(index, index+32)
            clean = x[s]
            t = torch.full((len(clean),), .65)
            a, b = schedule(t[0])
            noisy = a*clean+b*torch.randn(clean.shape, generator=rng)
            estimate = a*noisy-b*model(noisy, condition(t, labels[s]))
            mask, occupied = clean[:, 0] > 0, estimate[:, 0] > 0
            height = 24*(estimate[:, 1]-clean[:, 1]).abs()
            slope = 1.4*(estimate[:, 2:]-clean[:, 2:]).norm(dim=1)
            values = torch.stack([m.flatten(1).sum(dim=1) for m in
                                  (mask & occupied, mask | occupied, mask, mask*height, mask*slope)], dim=1)
            sums += groups[s].T @ values
        scores = []
        for n, row in zip(groups.sum(0).tolist(), sums):
            if not n:
                scores.append(None)
                continue
            both, union, pixels, height, slope = row.tolist()
            scores.append(dict(n=int(n), iou=round(both/union, 5), height=round(height/pixels, 4),
                               slope=round(slope/pixels, 4)))
        name = path.parent.name
        print(name, scores, flush=True)
        data[name] = dict(step=sample["step"], scores=scores)
    args.out.write_text(json.dumps(data, indent=2)+"\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("data", type=Path)
    parser.add_argument("out", type=Path)
    parser.add_argument("checkpoints", type=Path, nargs="+")
    parser.add_argument("--threads", type=int, default=2)
    compare(parser.parse_args())
