"""Two generative models over aligned footprints and roof heightfields."""
import argparse
from copy import deepcopy
import json
import math
from pathlib import Path

import torch
from torch import nn
from torch.nn import functional as F


KINDS = ("flat", "pitched")


def profiles(corpus, split):
    rows = corpus[split]
    size = corpus["side"]
    buffer = bytearray(b"".join(bytes.fromhex(row["heights"]) for row in rows))
    heights = torch.frombuffer(buffer, dtype=torch.uint8).reshape(-1, size, size).float()
    return torch.stack(((heights > 0).float() * 2 - 1, heights / 20 - 1), dim=1)


def schedule(t):
    t = t * (math.pi / 2)
    return t.cos(), t.sin()


class Block(nn.Module):
    def __init__(self, channels):
        super().__init__()
        self.norm = nn.GroupNorm(4, channels)
        self.conv = nn.Conv2d(channels, channels, 3, padding=1)
        self.out = nn.Conv2d(channels, channels, 3, padding=1)
        self.embed = nn.Linear(64, channels)

    def forward(self, x, condition):
        h = self.conv(F.silu(self.norm(x))) + self.embed(condition)[:, :, None, None]
        return x + self.out(F.silu(h))


class Denoiser(nn.Module):
    def __init__(self):
        super().__init__()
        self.embed = nn.Sequential(nn.Linear(34, 64), nn.SiLU(), nn.Linear(64, 64))
        self.register_buffer("freq", torch.exp(torch.linspace(0, math.log(1000), 16)))
        self.start = nn.Conv2d(2, 16, 3, padding=1)
        self.high = Block(16)
        self.down = nn.Conv2d(16, 32, 4, stride=2, padding=1)
        self.mid = Block(32)
        self.deep = nn.Conv2d(32, 48, 4, stride=2, padding=1)
        self.bottleneck = nn.ModuleList([Block(48), Block(48)])
        self.up = nn.Conv2d(48, 32, 3, padding=1)
        self.back = Block(32)
        self.out = nn.Sequential(nn.Conv2d(48, 16, 3, padding=1), nn.SiLU(), nn.Conv2d(16, 2, 3, padding=1))

    def forward(self, x, time, kind):
        phase = time[:, None] * self.freq
        h = self.embed(torch.cat([phase.cos(), phase.sin(), F.one_hot(kind, 2)], dim=1))
        high = self.high(self.start(x), h)
        mid = self.mid(self.down(high), h)
        low = self.deep(mid)
        for block in self.bottleneck:
            low = block(low, h)
        back = self.back(mid + self.up(F.interpolate(low, scale_factor=2, mode="nearest")), h)
        return self.out(torch.cat([high, F.interpolate(back, scale_factor=2, mode="nearest")], dim=1))


def train(args, corpus, data, labels):
    validation = profiles(corpus, "validation")
    validation_labels = torch.tensor([KINDS.index(row["type"]) for row in corpus["validation"]])
    model = Denoiser()
    average = deepcopy(model).requires_grad_(False)
    optimizer = torch.optim.AdamW(model.parameters(), lr=.001)
    by_kind = [torch.where(labels==i)[0] for i in range(len(KINDS))]
    for step in range(1, args.steps+1):
        picks = torch.cat([rows[torch.randint(len(rows), (args.batch//2,))] for rows in by_kind])
        source = data[picks]
        for axis in (-1, -2):
            if torch.rand(()) < .5:
                source = source.flip(axis)
        t = torch.rand(len(picks))
        scale, noise_scale = (term[:, None, None, None] for term in schedule(t))
        noise = torch.randn_like(source)
        target = scale * noise - noise_scale * source
        predicted = model(scale * source + noise_scale * noise, t, labels[picks])
        loss = F.mse_loss(predicted, target)
        optimizer.zero_grad(set_to_none=True)
        loss.backward()
        optimizer.step()
        with torch.no_grad():
            for target_weight, weight in zip(average.parameters(), model.parameters()):
                target_weight.lerp_(weight, max(.015, 1 / step))
        if step%250==0 or step==args.steps:
            with torch.no_grad():
                picks = torch.arange(min(64, len(validation)))
                source = validation[picks]
                t = torch.full((len(picks),), .65)
                scale, noise_scale = schedule(t[0])
                noise = torch.randn(source.shape, generator=torch.Generator().manual_seed(51))
                noisy = scale * source + noise_scale * noise
                restored = scale * noisy - noise_scale * average(noisy, t, validation_labels[picks])
                known, guess = source[:, 0]>0, restored[:, 0]>0
                iou = (known & guess).sum().item() / max(1, (known | guess).sum().item())
                mae = ((restored[:, 1] - source[:, 1]).abs()[known] * 20).mean().item()
            print(f"Step {step}: loss {loss.item():.3f}; held-out IoU {iou:.3f}; height MAE {mae:.2f} blocks", flush=True)
    torch.save(average.state_dict(), args.checkpoint)


@torch.no_grad()
def diffusion_samples(args, data, kind):
    model = Denoiser()
    model.load_state_dict(torch.load(args.checkpoint, weights_only=True))
    model.eval()
    values = torch.randn(args.count, *data.shape[1:])
    tags = torch.full((args.count,), kind)
    times = torch.linspace(1, 0, args.passes+1)
    for t, next_t in zip(times, times[1:]):
        scale, noise_scale = schedule(t)
        v = model(values, t.expand(args.count), tags)
        estimate = (scale * values - noise_scale * v).clamp(-1, 1)
        remainder = noise_scale * values + scale * v
        new_scale, new_noise_scale = schedule(next_t)
        values = new_scale * estimate + new_noise_scale * remainder
    return values


def shape_basis(data):
    vectors = data.flatten(1)
    mean = vectors.mean(0)
    centered = vectors - mean
    _, _, basis = torch.pca_lowrank(centered, q=min(32, len(data)-1), niter=5, center=False)
    return centered @ basis, basis, mean


def statistical_samples(args, codes):
    # A linear shape model with a locally sampled distribution in its latent space.
    distances = torch.cdist(codes, codes)
    near = distances.topk(min(20, len(codes)), largest=False).indices[:, 1:]
    anchors = torch.randint(len(codes), (args.count,))
    choices = near[anchors[:, None], torch.randint(near.shape[1], (args.count, 3))]
    weights = torch.rand(args.count, 3, 1)
    center = (codes[choices] * weights).sum(1) / weights.sum(1)
    return center + torch.randn_like(center) * codes.std(0) * .12


def latent_samples(args, codes):
    # Diffusion in the learned shape space instead of denoising each roof pixel.
    size = codes.shape[1]
    norms = codes.std(0).clamp(min=.001)
    source = codes / norms
    embedding = torch.exp(torch.linspace(0, math.log(1000), 16))
    model = nn.Sequential(nn.Linear(size+32, 128), nn.SiLU(), nn.Linear(128, 128),
                          nn.SiLU(), nn.Linear(128, size))
    optimizer = torch.optim.AdamW(model.parameters(), lr=.0015)

    def predict(x, t):
        phase = t * embedding
        return model(torch.cat((x, phase.sin(), phase.cos()), dim=1))

    for _ in range(args.latent_steps):
        examples = source[torch.randint(len(source), (96,))]
        t = torch.rand(len(examples), 1)
        scale, noise_scale = schedule(t)
        noise = torch.randn_like(examples)
        target = scale * noise - noise_scale * examples
        loss = F.mse_loss(predict(scale * examples + noise_scale * noise, t), target)
        optimizer.zero_grad(set_to_none=True)
        loss.backward()
        optimizer.step()

    with torch.no_grad():
        values = torch.randn(args.count, size)
        times = torch.linspace(1, 0, args.passes+1)
        for t, next_t in zip(times, times[1:]):
            scale, noise_scale = schedule(t)
            v = predict(values, t.expand(args.count, 1))
            estimate = (scale * values - noise_scale * v).clamp(-4, 4)
            remainder = noise_scale * values + scale * v
            new_scale, new_noise_scale = schedule(next_t)
            values = new_scale * estimate + new_noise_scale * remainder
    return values * norms


def largest_footprint(mask):
    result = torch.zeros_like(mask, dtype=torch.bool)
    cells = set(map(tuple, torch.nonzero(mask).tolist()))
    largest = []
    while cells:
        open_cells = [cells.pop()]
        for y, x in open_cells:
            for cell in ((y-1,x),(y+1,x),(y,x-1),(y,x+1)):
                if cell in cells:
                    cells.remove(cell)
                    open_cells.append(cell)
        if len(open_cells)>len(largest):
            largest = open_cells
    for y, x in largest:
        result[y, x] = True
    return result


def sample(args, corpus, data, labels):
    size = corpus["side"]
    rows = []
    originals = (data[:, 1].flatten(1) + 1) * 20
    for kind, name in enumerate(KINDS):
        subset = data[labels==kind]
        codes, basis, mean = shape_basis(subset)
        linear = statistical_samples(args, codes)
        direct = diffusion_samples(args, data, kind)
        with torch.random.fork_rng(devices=[]):
            latent = latent_samples(args, codes)

        def decode(points):
            return (points @ basis.T + mean).reshape(args.count, *data.shape[1:])

        for model, values in [("linear", decode(linear)), ("diffusion", direct), ("latent", decode(latent))]:
            for n, (occupancy, surface) in enumerate(values):
                mask = largest_footprint(occupancy>0)
                if mask.sum()<60 or torch.any(mask[[0,-1],:]) or torch.any(mask[:,[0,-1]]):
                    continue
                height = ((surface + 1) * 20).clamp(3, 36)
                height = height.round().to(torch.uint8) * mask
                candidate = height.flatten().float()
                reference = int(torch.argmin((originals-candidate).abs().sum(1)))
                row = corpus["train"][reference]
                known = originals[reference]>0.01
                footprint = mask.flatten()
                overlap = known & footprint
                if not overlap.any():
                    continue
                iou = overlap.sum() / (known | footprint).sum()
                mae = ((candidate-originals[reference]).abs()[overlap]).mean()
                if iou>.98 and mae<.45:
                    continue
                rows.append(dict(id=f"roof-field-{model}-{name}-{n+1:02}", model=model, type=name,
                                 heights=bytes(height.reshape(size*size).tolist()).hex(),
                                 near=row["id"], reference=row["heights"], source=row["source"],
                                 iou=round(iou.item(), 3), height_error=round(mae.item(), 2)))
    args.output.write_text(json.dumps(dict(side=size, credit=corpus["credit"], license=corpus["license"], samples=rows), allow_nan=False))
    print(f"Generated {len(rows)} retained profiles", flush=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("mode", choices=["train", "sample"])
    parser.add_argument("corpus", type=Path)
    parser.add_argument("checkpoint", type=Path)
    parser.add_argument("--output", type=Path)
    parser.add_argument("--steps", type=int, default=1750)
    parser.add_argument("--batch", type=int, default=12)
    parser.add_argument("--passes", type=int, default=48)
    parser.add_argument("--count", type=int, default=16)
    parser.add_argument("--latent-steps", type=int, default=2000)
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()
    if args.mode=="sample" and args.output is None:
        parser.error("sample requires --output")
    if args.batch<2 or args.count<1 or args.steps<1 or args.passes<1 or args.latent_steps<1:
        parser.error("expected positive batch, count, steps and passes")
    torch.manual_seed(args.seed)
    torch.set_num_threads(6)
    corpus = json.loads(args.corpus.read_text())
    data = profiles(corpus, "train")
    labels = torch.tensor([KINDS.index(row["type"]) for row in corpus["train"]])
    if any(sum(labels==kind)<3 for kind in range(len(KINDS))):
        parser.error("the corpus needs at least three training profiles per roof type")
    if args.mode=="train":
        train(args, corpus, data, labels)
    else:
        sample(args, corpus, data, labels)


if __name__=="__main__":
    main()
