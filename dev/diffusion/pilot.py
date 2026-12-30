"""CPU-sized masked diffusion for Cinderwild building voxels."""

import argparse
import json
import math
import time
from collections import deque
from dataclasses import dataclass
from pathlib import Path

import torch
from torch import nn
from torch.nn import functional as F


def grid(shape):
    axes = [torch.linspace(-1, 1, length) for length in shape]
    return torch.stack(torch.meshgrid(*axes, indexing="ij"))[None]


def conv(in_channels, out_channels):
    return nn.Sequential(nn.Conv3d(in_channels, out_channels, 3, padding=1),
                         nn.GroupNorm(4, out_channels), nn.SiLU())


class Denoiser(nn.Module):
    def __init__(self, shape, classes, families):
        super().__init__()
        self.tokens = nn.Embedding(classes + 1, 6)
        self.family = nn.Embedding(families, 24)
        self.time = nn.Sequential(nn.Linear(1, 24), nn.SiLU(), nn.Linear(24, 24))
        self.patch = nn.Conv3d(6, 24, 2, stride=2)
        self.local = conv(27, 24)
        self.down = nn.Conv3d(24, 36, 2, stride=2)
        self.middle = conv(36, 36)
        self.context = nn.Sequential(nn.Conv3d(36, 48, 2, stride=2), conv(48, 48))
        self.merge = conv(84, 36)
        self.refine = conv(60, 24)
        self.unpatch = nn.ConvTranspose3d(24, classes, 2, stride=2)
        self.register_buffer("coordinates", grid(tuple(n // 2 for n in shape)))

    def forward(self, tokens, family, fraction):
        raw = self.tokens(tokens).permute(0, 4, 1, 2, 3)
        conditioning = (self.family(family) + self.time(fraction[:, None]))[:, :, None, None, None]
        patches = self.patch(raw) + conditioning
        fine = self.local(torch.cat((patches, self.coordinates.expand(len(raw), -1, -1, -1, -1)), dim=1))
        medium = self.middle(self.down(fine))
        wide = F.interpolate(self.context(medium), size=medium.shape[2:], mode="nearest")
        merged = self.merge(torch.cat((medium, wide), dim=1))
        detail = F.interpolate(merged, size=fine.shape[2:], mode="nearest")
        return self.unpatch(self.refine(torch.cat((fine, detail), dim=1)))


def read_split(path, shape):
    volume = shape[0] * shape[1] * shape[2]
    data = torch.frombuffer(bytearray(path.read_bytes()), dtype=torch.uint8).view(-1, volume + 1)
    return data[:, 0], data[:, 1:].reshape(-1, *shape)


def corrupt(clean, generator, mode="mixed"):
    size, height, _, width = clean.shape
    fraction = torch.rand((size, 1, 1, 1), generator=generator) * .82 + .16
    random_mask = torch.rand(clean.shape, generator=generator) < fraction
    top = torch.arange(height)[None, :, None, None] >= torch.randint(3, 10, (size, 1, 1, 1), generator=generator)
    side = torch.arange(width)[None, None, None, :] >= width // 2 + torch.randint(-3, 5, (size, 1, 1, 1), generator=generator)
    if mode == "roof":
        return top.expand_as(clean)
    if mode == "wing":
        return side.expand_as(clean)
    pick = torch.rand((size, 1, 1, 1), generator=generator)
    return (pick < .12) | ((pick >= .12) & (pick < .27) & top) | ((pick >= .27) & (pick < .41) & side) | ((pick >= .41) & random_mask)


def predict_mask(model, clean, families, mask, classes):
    noisy = clean.masked_fill(mask, classes)
    fraction = mask.flatten(1).float().mean(dim=1)
    return model(noisy, families, fraction)


@torch.inference_mode()
def evaluation(model, validation, classes, batch, weights):
    model.eval()
    result = {}
    for mode in ("mixed", "roof", "wing"):
        rng = torch.Generator().manual_seed(701)
        losses, intersection, union = [], 0, 0
        for start in range(0, len(validation[0]), batch):
            family, volume = (data[start:start + batch].long() for data in validation)
            mask = corrupt(volume, rng, mode)
            logits = predict_mask(model, volume, family, mask, classes)
            loss = F.cross_entropy(logits.permute(0, 2, 3, 4, 1)[mask], volume[mask], weight=weights)
            guessed, actual = (logits.argmax(1) != 0) & mask, (volume != 0) & mask
            losses.append(loss.item())
            intersection += (guessed & actual).sum().item()
            union += (guessed | actual).sum().item()
        result[mode] = {"loss": round(sum(losses) / len(losses), 4), "occupancy_iou": round(intersection / max(1, union), 4)}
    model.train()
    return result


def train(args, meta):
    shape, classes = meta["shape"], len(meta["materials"])
    data = read_split(args.corpus / "train.bin", shape)
    validation = read_split(args.corpus / "validation.bin", shape)
    model = Denoiser(shape, classes, len(meta["families"])).to(memory_format=torch.channels_last_3d)
    optimizer = torch.optim.AdamW(model.parameters(), lr=.002)
    schedule = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, args.steps, eta_min=.0003)
    rng = torch.Generator().manual_seed(args.seed + 1)
    weights = torch.ones(classes)
    weights[0] = .26
    started = time.monotonic()
    args.out.mkdir(parents=True, exist_ok=True)
    print(json.dumps({"before_training": evaluation(model, validation, classes, args.batch, weights)}), flush=True)
    for step in range(1, args.steps + 1):
        ids = torch.randint(len(data[0]), (args.batch,), generator=rng)
        family, clean = (arr[ids].long() for arr in data)
        mask = corrupt(clean, rng)
        logits = predict_mask(model, clean, family, mask, classes)
        loss = F.cross_entropy(logits.permute(0, 2, 3, 4, 1)[mask], clean[mask], weight=weights)
        optimizer.zero_grad(set_to_none=True)
        loss.backward()
        nn.utils.clip_grad_norm_(model.parameters(), 1.0)
        optimizer.step()
        schedule.step()
        if step % 100 == 0:
            print(f"step {step}: masked loss {loss.item():.3f} after {time.monotonic() - started:.1f}s", flush=True)
        if step in {min(200, args.steps), args.steps}:
            metrics = evaluation(model, validation, classes, args.batch, weights)
            print(json.dumps({"step": step, "validation": metrics}), flush=True)
            checkpoint = {"model": model.state_dict(), "meta": meta, "step": step, "validation": metrics}
            torch.save(checkpoint, args.out / "model.pt")


@torch.inference_mode()
def denoise(model, tokens, family, mask_token, settings, rng):
    for step in range(settings.steps, 0, -1):
        masked = tokens == mask_token
        fraction = masked.flatten(1).float().mean(dim=1)
        logits = model(tokens, family, fraction).permute(0, 2, 3, 4, 1)
        logits[..., 0] += settings.air_bias
        if settings.sampler == "confidence":
            certainty = logits.softmax(-1).amax(-1)
            noise = torch.rand(tokens.shape, generator=rng) * (.12 * step / settings.steps)
            scores = (certainty + noise).masked_fill(~masked, -1).flatten(1)
            count = (masked.flatten(1).sum(1) + step - 1) // step
            indices = scores.topk(int(count.max()), dim=1).indices
            reveal = torch.zeros_like(scores, dtype=torch.bool)
            reveal.scatter_(1, indices, torch.arange(indices.shape[1])[None] < count[:, None])
            reveal = reveal.view_as(masked)
        else:
            # With a linear absorbing schedule a remaining mask has a 1/step chance of being resolved.
            reveal = masked & (torch.rand(tokens.shape, generator=rng) < 1 / step)
        if not reveal.any():
            continue
        probabilities = (logits[reveal] / settings.temperature).softmax(-1)
        tokens[reveal] = torch.multinomial(probabilities, 1, generator=rng).flatten()
    return tokens


@dataclass(frozen=True)
class Sampler:
    steps: int
    temperature: float
    air_bias: float
    sampler: str


def grounded(blocks):
    # Keep the raw sample for evaluation. Display only components touching the lot.
    occupied = {tuple(row[:3]): row for row in blocks}
    seen = {p for p in occupied if p[1] == 0}
    queue = deque(seen)
    offsets = [(1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)]
    while queue:
        x, y, z = queue.popleft()
        for a, b, c in offsets:
            point = x + a, y + b, z + c
            if point in occupied and point not in seen:
                seen.add(point)
                queue.append(point)
    return [row for position, row in occupied.items() if position in seen]


def sample(args, meta):
    checkpoint = torch.load(args.model, map_location="cpu", weights_only=True)
    if checkpoint["meta"] != meta:
        raise ValueError("The checkpoint came from a different voxel corpus.")
    shape, materials, families = meta["shape"], meta["materials"], meta["families"]
    classes, (_, depth, width) = len(materials), shape
    model = Denoiser(shape, classes, len(families)).to(memory_format=torch.channels_last_3d)
    model.load_state_dict(checkpoint["model"])
    model.eval()
    reference = json.loads((args.corpus / "references.json").read_text())
    role = {name: i for i, names in enumerate(meta["roles"]) for name in names}
    rng = torch.Generator().manual_seed(args.seed)
    batch, family_ids, origins = [], [], []
    for family, kind in enumerate(families):
        pool = [sample for sample in reference if sample["family"] == kind]
        for trial in range(args.per_family):
            source = pool[(trial + args.seed) % len(pool)]
            keep = {}
            volume = torch.full(shape, classes, dtype=torch.long)
            if args.mode != "whole":
                if args.mode == "roof":
                    cutoff = {"cottage": 4, "roundhouse": 3, "stilt": 8}[kind]
                    volume[:cutoff] = 0
                else:
                    volume[:, :, :width // 2 + 2] = 0
                for row in source["blocks"]:
                    x, y, z, material, *_ = row
                    position = y, z + depth // 2, x + width // 2
                    if volume[position] != classes:
                        volume[position] = role[material]
                        keep[x, y, z] = row
            batch.append(volume)
            family_ids.append(family)
            origins.append((source, keep))
    sampler = ("posterior" if args.mode == "whole" else "confidence") if args.sampler == "auto" else args.sampler
    air_bias = (0 if args.mode == "whole" else .7) if args.air_bias is None else args.air_bias
    settings = Sampler(args.steps, args.temperature, air_bias, sampler)
    volumes = denoise(model, torch.stack(batch), torch.tensor(family_ids), classes, settings, rng)
    args.out.mkdir(parents=True, exist_ok=True)
    for index, (volume, family, (source, keep)) in enumerate(zip(volumes, family_ids, origins), 1):
        rows = []
        for y, z, x in volume.nonzero().tolist():
            material = materials[volume[y, z, x]]
            x, z = x - width // 2, z - depth // 2
            rows.append(keep.get((x, y, z), [x, y, z, material]))
        connected = grounded(rows)
        emitted = {tuple(row[:3]): row for row in connected}
        emitted.update(keep)
        building = {"format": "cinderwild-schematic-1", "name": f"Diffusion {args.mode} · {meta['labels'][family]} {index}",
                    "blocks": list(emitted.values()), "diffusion": {"mode": args.mode, "family": families[family],
                    "training_steps": checkpoint["step"], "seed": args.seed,
                    "sampler": sampler, "steps": args.steps, "temperature": args.temperature, "air_bias": air_bias,
                    "reference": source["seed"] if args.mode != "whole" else None, "raw_blocks": len(rows), "grounded_blocks": len(connected)}}
        path = args.out / f"{args.mode}-{families[family]}-{index:02}.json"
        path.write_text(json.dumps(building, separators=(",", ":")) + "\n")
        print(f"{path.name}: {len(connected)}/{len(rows)} grounded, {len(keep)} reference blocks", flush=True)


def positive(value):
    number = int(value)
    if number < 1:
        raise argparse.ArgumentTypeError("Expected a positive integer.")
    return number


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--threads", type=positive, default=6)
    parser.add_argument("--seed", type=int, default=31)
    sub = parser.add_subparsers(dest="command", required=True)
    fit = sub.add_parser("train")
    fit.add_argument("corpus", type=Path)
    fit.add_argument("out", type=Path)
    fit.add_argument("--steps", type=positive, default=900)
    fit.add_argument("--batch", type=positive, default=8)
    draw = sub.add_parser("sample")
    draw.add_argument("corpus", type=Path)
    draw.add_argument("model", type=Path)
    draw.add_argument("out", type=Path)
    draw.add_argument("--mode", choices=("whole", "roof", "wing"), default="roof")
    draw.add_argument("--steps", type=positive, default=32)
    draw.add_argument("--per-family", type=positive, default=2)
    draw.add_argument("--temperature", type=float, default=.55)
    draw.add_argument("--air-bias", type=float)
    draw.add_argument("--sampler", choices=("auto", "confidence", "posterior"), default="auto")
    args = parser.parse_args()
    if args.command == "sample" and (not math.isfinite(args.temperature) or args.temperature <= 0):
        parser.error("Sampling temperature must be positive and finite.")
    torch.set_num_threads(args.threads)
    torch.manual_seed(args.seed)
    meta = json.loads((args.corpus / "corpus.json").read_text())
    (train if args.command == "train" else sample)(args, meta)


if __name__ == "__main__":
    main()
