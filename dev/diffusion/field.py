"""Denoise signed footprints and roof planes measured from real buildings."""
import argparse
from copy import deepcopy
import json
import math
from pathlib import Path
import time

import torch
from torch import nn
from torch.nn import functional as F


def examples(folder, split):
    data = torch.frombuffer(bytearray((folder / (split + ".bin")).read_bytes()), dtype=torch.int8)
    records = data.view(-1, 12 + 4*24*24)
    return records[:, 12:].view(-1, 4, 24, 24).float()/127, records[:, :12].float()


def condition(t, tags):
    a = t[:, None] * math.pi * torch.tensor([1., 2., 4., 8., 16., 32.])
    return torch.cat((a.sin(), a.cos(), tags), dim=1)


class Layer(nn.Module):
    def __init__(self, inputs, outputs, down=False):
        super().__init__()
        self.conv = nn.Conv2d(inputs, outputs, 2 if down else 3,
                              stride=2 if down else 1, padding=0 if down else 1)
        self.condition = nn.Linear(24, outputs, bias=False)
        self.norm = nn.GroupNorm(4, outputs)

    def forward(self, x, c):
        h = self.conv(x) + self.condition(c)[:, :, None, None]
        return F.silu(self.norm(h))


class SurfaceModel(nn.Module):
    def __init__(self):
        super().__init__()
        self.first = Layer(6, 36)
        self.high = Layer(36, 36)
        self.down = Layer(36, 48, True)
        self.middle = Layer(48, 48)
        self.low = Layer(48, 60, True)
        self.deep1 = Layer(60, 60)
        self.deep2 = Layer(60, 60)
        self.up = Layer(48+60, 48)
        self.back = Layer(36+48, 36)
        self.refine = Layer(36, 36)
        self.output = nn.Conv2d(36, 4, 1)
        axis = torch.linspace(-1, 1, 24)
        self.register_buffer("grid", torch.stack(torch.meshgrid(axis, axis, indexing="ij"))[None])

    def forward(self, x, c):
        def join(a, b):
            return torch.cat((a, F.interpolate(b, scale_factor=2, mode="nearest")), dim=1)
        x = torch.cat((x, self.grid.expand(len(x), -1, -1, -1)), dim=1)
        x = self.first(x.contiguous(memory_format=torch.channels_last), c)
        fine = x + self.high(x, c)
        x = self.down(fine, c)
        mid = x + self.middle(x, c)
        x = self.low(mid, c)
        x = x + self.deep1(x, c)
        x = x + self.deep2(x, c)
        x = self.up(join(mid, x), c)
        x = self.back(join(fine, x), c)
        return self.output(x + self.refine(x, c))


def schedule(t):
    phase = t * math.pi / 2
    return phase.cos(), phase.sin()


@torch.inference_mode()
def measure(model, validation):
    clean, labels = validation
    totals = torch.zeros(4, dtype=torch.float64)
    gen = torch.Generator().manual_seed(91)
    for start in range(0, len(clean), 32):
        x = clean[start:start+32]
        t = torch.full((len(x),), .65)
        a, b = schedule(t[0])
        noisy = a*x + b*torch.randn(x.shape, generator=gen)
        tags = labels[start:start+32]
        y = a*noisy - b*model(noisy, condition(t, tags))
        actual, guess = x[:, 0] > 0, y[:, 0] > 0
        totals += torch.tensor([(actual & guess).sum(), (actual | guess).sum(),
                                (y[:, 1]-x[:, 1]).abs()[actual].sum(), actual.sum()])
    return f"footprint IoU {totals[0]/totals[1]:.4f}, height error {24*totals[2]/totals[3]:.2f} blocks"


def train(args):
    tic = time.monotonic()
    meta = json.loads((args.data / "field.json").read_text())
    x, labels = examples(args.data, "train")
    validation = examples(args.data, "validation")
    assert len(x) == meta["train"] and len(validation[0]) == meta["validation"]
    net = SurfaceModel().to(memory_format=torch.channels_last)
    parent_step = 0
    parent_count = len(x)
    if args.adapt:
        parent = torch.load(args.adapt, map_location="cpu", weights_only=True)
        if any(parent["meta"][k] != meta[k] for k in ("side", "tags")):
            raise ValueError("The parent model uses different roof maps")
        parent_step = parent["step"]
        parent_count = parent["meta"]["train"]
        if parent_count > len(x):
            raise ValueError("Put the old corpus first and append the extra sources")
        net.load_state_dict(parent["model"])
    average = deepcopy(net).requires_grad_(False)
    params = sum(t.numel() for t in net.parameters())
    print("Training", params, "parameters on", len(x), "examples", flush=True)
    rate = .0003 if args.adapt else .0015
    opt = torch.optim.AdamW(net.parameters(), lr=rate)
    schedule_lr = torch.optim.lr_scheduler.CosineAnnealingLR(opt, args.steps, eta_min=rate*.1)
    # Give uncommon shapes more turns. Reflect the surfaces and reverse
    # the corresponding slope signs together.
    weights = 1 + labels[:, 5]*1.7 + labels[:, 10]*1.1 + labels[:, 11]*.7
    if args.pitched and not args.mix:
        raise ValueError("Pitched sampling is for adaptation runs with --mix")
    if args.mix:
        # Match masks, noise and flips across the adaptation trials. Keep
        # the original sampling stream in every unchanged slot. A change
        # in fantasy share displaces only baseline examples.
        groups = torch.frombuffer(bytearray((args.data / "train-groups.bin").read_bytes()), dtype=torch.uint8)
        if len(groups) != len(weights) or not args.adapt or any(
                v < 0 or not math.isfinite(v) for v in args.mix) or sum(args.mix) > 1:
            raise ValueError("Expected the fraction sampled from each added domain")
        # A construction year cannot tell us if the existing roof has
        # been replaced. Measure slopes on the training maps themselves.
        # Keep a small chance of low-slope examples to retain diversity.
        if args.pitched:
            mask = x[:, 0] > 0
            pitch = 1.4*torch.linalg.vector_norm(x[:, 2:], dim=1)
            area = mask.sum((1, 2))
            steep = ((pitch >= .65) & mask).sum((1, 2))
            flat = ((pitch < .18) & mask).sum((1, 2))
            pitched = (steep >= .35*area) & (flat < .35*area)
            weights *= torch.where(pitched, 1., .10)
        n = args.batch*args.steps
        rng = torch.Generator().manual_seed(args.seed+105)
        positions = torch.randperm(n, generator=rng)
        ids = torch.multinomial(weights[:parent_count], n, replacement=True, generator=rng)
        start, counts = 0, []
        for code, share in enumerate(args.mix, 1):
            num = int(n*share)
            counts.append(num)
            if num:
                # Avoid upweighting a few favourite artist meshes twice.
                w = (groups == code).float()
                if code != 3:
                    w *= weights
                ids[positions[start:start+num]] = torch.multinomial(w, num, replacement=True, generator=rng)
                start += num
        print("Draws from original, 1100-1550, 1551-1750 and games:", [n-start, *counts], flush=True)
        ids = ids.view(args.steps, args.batch)
        meta["adaptation"] = dict(parentStep=parent_step, parentExamples=parent_count,
                                  draws=[n-start, *counts], steps=args.steps, batch=args.batch, rate=rate)
        if args.pitched:
            meta["adaptation"]["pitchedDraws"] = int(pitched[ids].sum())
            print("Draws with predominantly pitched surfaces:", meta["adaptation"]["pitchedDraws"], flush=True)
    else:
        ids = torch.multinomial(weights, args.batch*args.steps, replacement=True).view(args.steps, args.batch)
    args.out.mkdir(parents=True, exist_ok=True)
    for step, indices in enumerate(ids, 1):
        clean = x[indices]
        for axis in (2, 3):
            if torch.rand(()) < .5:
                clean = clean.flip(axis)
                clean[:, 5-axis] *= -1
        # Hide descriptive tags individually. Some batches include no
        # tags at all. No field of a starter building is supplied.
        known = torch.rand(args.batch, 12) < torch.rand(args.batch, 1)
        known &= torch.rand(args.batch, 1) > .18
        t = torch.rand(args.batch)
        a, b = (v[:, None, None, None] for v in schedule(t))
        noise = torch.randn_like(clean)
        target = a*noise - b*clean
        velocity = net(a*clean + b*noise, condition(t, labels[indices]*known))
        error = (velocity-target).square()
        # The outline matters throughout the tile. Height and direction
        # matter most over the building and around its edges.
        weight = .5 + 1.75*(clean[:, :1] >= -.17)
        loss = .35*error[:, 0].mean() + .65*(error[:, 1:]*weight).mean()
        opt.zero_grad(set_to_none=True)
        loss.backward()
        nn.utils.clip_grad_norm_(net.parameters(), 1.)
        opt.step()
        schedule_lr.step()
        with torch.no_grad():
            torch._foreach_lerp_(list(average.parameters()), list(net.parameters()), max(.01, 1/step))
        if step%250 == 0:
            print(f"Step {step}, loss {loss.item():.4f}, {time.monotonic()-tic:.1f}s", flush=True)
        if step in (1000, args.steps):
            print("Validation with added noise at t=0.65,", measure(average, validation), flush=True)
            torch.save({"model": average.state_dict(), "meta": meta, "step": parent_step+step,
                        "seed": args.seed}, args.out / "field.pt")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("data", type=Path)
    parser.add_argument("out", type=Path)
    parser.add_argument("--steps", type=int, default=6000)
    parser.add_argument("--batch", type=int, default=16)
    parser.add_argument("--threads", type=int, default=5)
    parser.add_argument("--seed", type=int, default=89)
    parser.add_argument("--adapt", type=Path, help="Continue from this surface EMA, with a fresh optimizer")
    parser.add_argument("--mix", type=float, nargs=3, metavar=("EARLY", "LATER", "GAMES"),
                        help="Draw fractions for dated and fantasy sources. Sample the rest as in the parent.")
    parser.add_argument("--pitched", action="store_true", help="Favor pitched survey roofs within each group")
    options = parser.parse_args()
    torch.set_num_threads(options.threads)
    torch.manual_seed(options.seed)
    train(options)
