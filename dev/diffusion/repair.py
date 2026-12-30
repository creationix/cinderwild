"""Learn to restore whole voxel drafts, including visible cells."""
import argparse
from pathlib import Path
import json
import time

import torch
from torch import nn
from torch.nn import functional as F

from pilot import Denoiser, read_split


class ColumnRepair(nn.Module):
    """Treat every vertical stack as one feature vector on a 32 x 32 plan."""
    def __init__(self, classes=7):
        super().__init__()
        self.classes = classes
        self.tokens = nn.Embedding(7, 4)
        self.family = nn.Embedding(3, 60)
        axis = torch.linspace(-1, 1, 32)
        self.register_buffer("coordinates", torch.stack(torch.meshgrid(axis, axis, indexing="ij"))[None])
        self.input = nn.Conv2d(24 * 4 + 2, 60, 1)
        self.layers = nn.ModuleList(
            nn.Sequential(nn.Conv2d(60, 60, 3, dilation=d, padding=d, bias=False),
                          nn.BatchNorm2d(60), nn.SiLU())
            for d in (1, 1, 2, 3, 2, 1, 1, 1))
        self.output = nn.Conv2d(60, 24 * classes, 1)

    def forward(self, tokens, family, fraction):
        x = self.tokens(tokens).permute(0, 1, 4, 2, 3).flatten(1, 2)
        x = torch.cat((x, self.coordinates.expand(len(x), -1, -1, -1)), dim=1)
        x = self.input(x.contiguous(memory_format=torch.channels_last)) + self.family(family)[:, :, None, None]
        for i in range(0, len(self.layers), 2):
            x = x + self.layers[i+1](self.layers[i](x))
        output = self.output(x).reshape(-1, 24, self.classes, 32, 32).transpose(1, 2)
        return output.scatter_add(1, tokens[:, None], torch.full_like(output[:, :1], 2.))


def damaged(clean, rng):
    # All corruptions are visible roles including air. Simulate missing
    # sections, roof steps, extra blocks and accidental material switches.
    size, y, z, x = clean.shape
    def rand(*shape):
        return torch.rand(shape, generator=rng)
    def chance():
        return rand(size, 1, 1, 1)

    shifted = clean.roll(1 if rand(1).item() < .5 else -1, 1 + int(rand(1).item()*3))
    amount = chance() * .6
    draft = torch.where(rand(*clean.shape) < amount, shifted, clean)
    # Move or drop small connected patches, too.
    patches = rand(size, y//2, z//4, x//4) < chance() * .25
    patches = patches.repeat_interleave(2, 1).repeat_interleave(4, 2).repeat_interleave(4, 3)
    draft = torch.where(patches, torch.where(chance() < .45, 0, shifted), draft)
    draft.masked_fill_(rand(*clean.shape) < chance() * .15, 0)
    wrong = (rand(*clean.shape) < chance() * .1) & ((draft != 0) | (rand(*clean.shape) < .025))
    draft[wrong] = torch.randint(1, 7, (int(wrong.sum()),), generator=rng)
    return draft


@torch.no_grad()
def predicted(teacher, clean, family, rng):
    # Include the first network's actual guesses at several noise levels.
    shape = (len(clean), 1, 1, 1)
    mask = torch.rand(clean.shape, generator=rng) < .2 + .74 * torch.rand(shape, generator=rng)
    logits = teacher(clean.masked_fill(mask, 7), family, mask.float().mean((1, 2, 3)))
    logits[:, 0] += torch.rand(shape, generator=rng) * 1.3
    return torch.where(mask, logits.argmax(1), clean)


def objective(logits, clean, draft, weights, target):
    # Reconstruct intact cells too. Give extra signal to actual mistakes,
    # openings and the thin surface where occupied space meets air.
    per_cell = F.cross_entropy(logits, target, weight=weights, reduction="none")
    occupied = (clean != 0).float()
    boundary = F.max_pool3d(occupied, 3, stride=1, padding=1)
    emphasis = .15 + boundary + (clean != draft) * 2
    reconstruction = (per_cell * emphasis).sum() / emphasis.sum()
    # A soft target for every shared face. Missing just one block in a
    # wall breaks several connections. Penalize filled-in voids as well.
    probabilities = logits.softmax(1)
    filled = 1 - probabilities[:, 0]
    if logits.shape[1] == 9:
        # Exterior air and room air should never share a face. The doorway
        # has its own label, so this constraint still permits an opening.
        outside, inside = probabilities[:, 0], probabilities[:, 7]
        filled = filled - inside - probabilities[:, 8]
        # Only penalise leaks across faces, leaving diagonal joints alone.
        neighbours = torch.zeros_like(outside)
        for axis in (1, 2, 3):
            neighbours += outside.roll(1, axis) + outside.roll(-1, axis)
        reconstruction = reconstruction + 1.5 * (inside * neighbours).mean()
    edges = 0
    for axis in (1, 2, 3):
        edges += (filled.diff(dim=axis) - occupied.diff(dim=axis)).abs().mean()
    return reconstruction + .6 * edges


def stats(output, clean, noisy):
    blocks = clean != 0
    predicted = output != 0
    return [
        int((predicted & blocks).sum()), int((predicted | blocks).sum()),
        int((noisy != clean).sum()), int((output != clean).sum()),
        int(((output == clean) & (noisy != clean)).sum()),
        int(((output != clean) & (noisy == clean)).sum())
    ]


@torch.inference_mode()
def evaluate(model, dataset, teacher, batch):
    rng = torch.Generator().manual_seed(722)
    model.eval()
    for mode in ("damage", "predictions", "clean"):
        results = []
        for start in range(0, len(dataset[0]), batch):
            family, labels = (a[start:start+batch].long() for a in dataset)
            clean = labels.masked_fill(labels >= 7, 0)
            if mode == "damage":
                noisy = damaged(clean, rng)
            elif mode == "predictions":
                noisy = predicted(teacher, clean, family, rng)
            else:
                noisy = clean
            out = model(noisy, family, torch.zeros(len(clean))).argmax(1)
            out.masked_fill_(out >= 7, 0)
            results.append(stats(out, clean, noisy))
        intersection, union, before, after, fixed, broken = map(sum, zip(*results))
        print(mode, "IoU", round(intersection/union, 4), "errors", before, "->", after,
              "fixed", fixed, "introduced", broken, flush=True)
    model.train()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("corpus", type=Path)
    parser.add_argument("checkpoint", type=Path)
    parser.add_argument("out", type=Path)
    parser.add_argument("--steps", type=int, default=3000)
    parser.add_argument("--threads", type=int, default=4)
    parser.add_argument("--seed", type=int, default=187)
    parser.add_argument("--batch", type=int, default=8)
    parser.add_argument("--columns", action="store_true")
    parser.add_argument("--rooms", action="store_true")
    args = parser.parse_args()
    torch.set_num_threads(args.threads)
    torch.manual_seed(args.seed)
    rng = torch.Generator().manual_seed(args.seed + 1)
    start = time.monotonic()
    base = torch.load(args.checkpoint, map_location="cpu", weights_only=True)
    meta = json.loads((args.corpus / "corpus.json").read_text())
    if meta != base["meta"]:
        raise ValueError("Mismatched corpus")
    def network():
        net = Denoiser(meta["shape"], 7, 3).to(memory_format=torch.channels_last_3d)
        net.load_state_dict(base["model"])
        return net
    teacher = network().eval().requires_grad_(False)
    classes = 9 if args.rooms else 7
    args.columns |= args.rooms
    model = ColumnRepair(classes).to(memory_format=torch.channels_last) if args.columns else network()
    ext = "-rooms.bin" if args.rooms else ".bin"
    train = read_split(args.corpus / ("train" + ext), meta["shape"])
    validation = read_split(args.corpus / ("validation" + ext), meta["shape"])
    optimizer = torch.optim.AdamW(model.parameters(), lr=.002 if args.columns else .001)
    schedule = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, args.steps, eta_min=.0001)
    weights = torch.tensor([.65, 1., 1., 1., 1., 1., 1., .55, 4.])[:classes]
    args.out.mkdir(parents=True, exist_ok=True)
    for step in range(1, args.steps + 1):
        ids = torch.randint(len(train[0]), (args.batch,), generator=rng)
        family, target = (a[ids].long() for a in train)
        clean = target.masked_fill(target >= 7, 0)
        if step % 3 == 0:
            draft = predicted(teacher, clean, family, rng)
        elif step % 13 == 0:
            draft = clean
        else:
            draft = damaged(clean, rng)
        logits = model(draft, family, torch.zeros(len(clean)))
        loss = objective(logits, clean, draft, weights, target)
        optimizer.zero_grad(set_to_none=True)
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
        optimizer.step()
        schedule.step()
        if step % 200 == 0:
            print(f"Repair {step}: loss {loss.item():.4f} after {time.monotonic()-start:.1f}s", flush=True)
        if step in {500, args.steps}:
            evaluate(model, validation, teacher, args.batch)
            torch.save({"model": model.state_dict(), "meta": meta, "step": step,
                        "parent": base["step"]}, args.out / "repair.pt")


if __name__ == "__main__":
    main()
