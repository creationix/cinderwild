"""Full-resolution, paired masked voxel diffusion for the whole Cinderwild lot."""
import argparse
from copy import deepcopy
import gzip
import json
import math
from pathlib import Path
import time

import torch
from torch import nn
from torch.nn import functional as F


SHAPE = (48, 64, 64)
MASK = 12
HOUSE = 3
PAIRED = 4


def patches(data):
    # 2 x 2 x 2 subcells, each with its own prediction. Nothing is averaged.
    return data.reshape(-1, 24, 2, 32, 2, 32, 2).permute(0, 1, 3, 5, 2, 4, 6).flatten(-3)


def voxels(data):
    return data.view(-1, 24, 32, 32, 2, 2, 2).permute(0, 1, 4, 2, 5, 3, 6).reshape(-1, *SHAPE)


def layer(incoming, outgoing, kernel, stride=1):
    dims = (kernel,)*3 if isinstance(kernel, int) else kernel
    padding = tuple((n-1)//2 for n in dims)
    return nn.Sequential(nn.Conv3d(incoming, outgoing, dims, stride=stride, padding=padding, bias=False),
                         nn.BatchNorm3d(outgoing), nn.LeakyReLU(.125))


class Exchange(nn.Module):
    """Every coarse part of the lot attends to all the other parts."""
    def __init__(self, width, hidden, local_only=False):
        super().__init__()
        self.local_only = local_only
        self.norm1 = nn.LayerNorm(width)
        self.qkv = nn.Linear(width, 3*width)
        self.mix = nn.Linear(width, width)
        self.norm2 = nn.LayerNorm(width)
        self.expand = nn.Linear(width, hidden)
        self.reduce = nn.Linear(hidden, width)

    def forward(self, x):
        b, length, width = x.shape
        qkv = self.qkv(self.norm1(x)).view(b, length, 3, width//48, 48)
        q, k, v = qkv.permute(2, 0, 3, 1, 4).unbind()
        # The local control keeps all projections trainable at exactly
        # the same width and depth, but never mixes different tokens.
        y = (F.silu(q)*k + v if self.local_only else F.scaled_dot_product_attention(q, k, v))
        x = x + self.mix(y.transpose(1, 2).reshape(b, length, width))
        return x + self.reduce(F.silu(self.expand(self.norm2(x))))


class GlobalContext(nn.Module):
    """Mix 3 x 4 x 4 tokens then return separate features to each 8-block cell."""
    def __init__(self, channels, width, hidden, local_only=False):
        super().__init__()
        self.width = width
        self.hidden = hidden
        self.encode = nn.Linear(channels*8, width)
        self.position = nn.Parameter(.05*torch.randn(1, 48, width))
        self.layers = nn.Sequential(*(Exchange(width, hidden, local_only) for _ in range(4)))
        self.norm = nn.LayerNorm(width)
        self.decode = nn.Linear(width, channels*8)

    def forward(self, x):
        batch, channels = x.shape[:2]
        parts = x.view(batch, channels, 3, 2, 4, 2, 4, 2)
        tokens = parts.permute(0, 2, 4, 6, 3, 5, 7, 1).reshape(batch, 48, -1)
        result = self.layers(self.encode(tokens) + self.position)
        output = self.decode(self.norm(result)).view(batch, 3, 4, 4, 2, 2, 2, channels)
        return output.permute(0, 7, 1, 4, 2, 5, 3, 6).reshape_as(x)


class LotModel(nn.Module):
    def __init__(self, size=0, small=None):
        super().__init__()
        self.size = size
        fine, mid, low = (36, 60, 96) if size else (24, 36, 48)
        self.tokens = nn.Embedding(13, 3)
        self.hint = nn.Embedding(13, 3)
        self.kind = nn.Embedding(5, fine)
        self.time = nn.Linear(2, fine, bias=False)
        self.input = nn.Linear(54, fine)
        self.local = layer(fine, fine, (1, 3, 3))
        self.vertical = layer(fine, fine, (3, 1, 1))
        self.down = layer(fine, mid, 2, 2)
        self.middle = layer(mid, mid, 3)
        self.low = layer(mid, low, 2, 2)
        self.deep = layer(low, low, 3)
        self.context = layer(low, low, 3)
        self.merge = layer(mid+low, mid, 3)
        self.project = layer(mid, fine, 1)
        self.detail = layer(fine, fine, (1, 3, 3))
        self.finish = layer(fine, fine, (3, 1, 1))
        self.decode = nn.Linear(fine, 96)
        self.copy = nn.Embedding(13, 12)
        with torch.no_grad():
            self.copy.weight.copy_(F.pad(torch.eye(12)*3., (0, 0, 0, 1)))
        y, z, x = torch.meshgrid(torch.arange(24), torch.arange(32), torch.arange(32), indexing="ij")
        cycle = F.one_hot(y%3, 3)
        grid = torch.stack((y/12-1, z/16-1, x/16-1), -1)
        self.register_buffer("grid", torch.cat((grid, cycle), -1)[None])
        if size or small in ("attention", "local"):
            # Keep the spatial resolution, patch count, attention depth
            # and per-head width fixed across all capacity trials.
            width = {0: 48, 10: 432, 20: 624, 30: 768}[size]
            local = sum(p.numel() for p in self.parameters())
            fixed = local + 16*width**2 + (16*low+48+4*9+2)*width + 8*low
            hidden = 12*round((size*1000000-fixed)/(12*(8*width+4))) if size else 96
            self.exchange = GlobalContext(low, width, hidden, small == "local")
        if size or small:
            # Large runs use small batches. Keep the statistics of a
            # fully masked building independent of other examples in it.
            for block in (self.local, self.vertical, self.down, self.middle, self.low, self.deep,
                          self.context, self.merge, self.project, self.detail, self.finish):
                block[1] = nn.GroupNorm(6, block[0].out_channels)

    def features(self, tokens, hint, kind):
        # Inputs are all the uncertain voxels, plus either the bare shell
        # or a constant "no shell" code. No teacher details are visible.
        t = (tokens == MASK).float().mean((1, 2, 3, 4))
        cond = self.kind(kind) + self.time(torch.stack((t, t*t), dim=1))
        x = torch.cat((self.tokens(tokens).flatten(-2), self.hint(hint).flatten(-2),
                       self.grid.expand(len(tokens), -1, -1, -1, -1)), dim=-1)
        high = F.leaky_relu(self.input(x)+cond[:, None, None, None, :], .125).permute(0, 4, 1, 2, 3)
        high = high + self.vertical(self.local(high))
        mid = self.down(high)
        mid = mid + self.middle(mid)
        low = self.low(mid)
        low = low + self.deep(low)
        if hasattr(self, "exchange"):
            low = low + self.exchange(low)
        low = low + self.context(low)
        mixed = self.merge(torch.cat((mid, F.interpolate(low, scale_factor=2)), 1))
        detail = high + F.interpolate(self.project(mixed), scale_factor=2)
        result = high + self.finish(self.detail(detail))
        return result.permute(0, 2, 3, 4, 1)

    def forward(self, tokens, hint, kind):
        features = self.features(tokens, hint, kind)
        return self.decode(features).unflatten(-1, (8, 12)) + self.copy(hint)


def read(path, meta, part, limit=None):
    total = limit or meta["splits"][part]["total"]
    data = bytearray(total*(1+48*64*64))
    with gzip.open(path / (part+".bin.gz"), "rb") as file:
        if file.readinto(data) != len(data) or (not limit and file.read(1)):
            raise ValueError("Incorrect number of lot records")
    rows = torch.frombuffer(data, dtype=torch.uint8).view(total, -1)
    return rows[:, 0], rows[:, 1:].reshape(-1, *SHAPE)


def test_data(path, expected):
    # A new test generator can use different record counts and origins,
    # but the model's input format and meanings must be identical.
    meta = json.loads((path/"lot.json").read_text())
    if any(meta[k] != expected[k] for k in ("shape", "families", "materials")):
        raise ValueError("Incompatible test set")
    return read(path, meta, "validation")


def transform(grid, variant):
    # The two labels share one byte per cell. This transforms both halves
    # of the pair in one operation. No token in this palette has a facing.
    if variant & 4:
        grid = grid.flip(2)
    return grid.rot90(variant & 3, (1, 2))


class FreshLots:
    def __init__(self, args):
        self.folder = args.fresh
        self.shard = -1
        source = json.loads((self.folder/"manifest.json").read_text())
        self.size = source["shard"]
        self.batch = args.batch
        required = (args.stop or args.steps)*args.batch
        if self.size % self.batch or source["count"] < required:
            raise ValueError("Insufficient fresh lots for the requested training schedule.")
        self.seed = source["seed"]
        rng = torch.Generator().manual_seed(args.seed+9)
        # Balanced over each eight consecutive examples, in a random order.
        self.variants = torch.rand((args.steps*args.batch+7)//8, 8, generator=rng).argsort(1).flatten()
        if args.no_orientations:
            self.variants.zero_()

    def __getitem__(self, step):
        start = (step-1)*self.batch
        shard, first = divmod(start, self.size)
        if shard != self.shard:
            data = bytearray(self.size*(1+48*64*64))
            with gzip.open(self.folder/f"{shard}.bin.gz", "rb") as file:
                if file.readinto(data) != len(data) or file.read(1):
                    raise ValueError("Incomplete fresh shard")
            self.records = torch.frombuffer(data, dtype=torch.uint8).view(self.size, -1)
            self.shard = shard
        rows = self.records[first:first+self.batch]
        grids = rows[:, 1:].reshape(-1, *SHAPE)
        return rows[:, 0], torch.stack([transform(grid, int(self.variants[start+i]))
                                        for i, grid in enumerate(grids)])


def corrupt(labels, grid, task=None, augmented=False):
    n = len(labels)
    use_hint = (labels == HOUSE) & (torch.rand(n) < .58)
    if task is not None:
        use_hint = (labels == HOUSE) & (task == "details")
    kind = torch.where(use_hint, PAIRED, labels).long()
    if not task and not augmented and torch.rand(()) < .5:
        # Reflect about the same vertical axis for both halves of a pair.
        grid = grid.flip(3)
    values = patches(grid)
    target = (values & 15).long()
    hint = torch.where(use_hint[:, None, None, None, None], values >> 4, MASK).long()
    fraction = torch.rand(n, 1, 1, 1, 1)*.9 + .09
    partial = torch.rand(n, 1, 1, 1, 1)
    mask = (torch.rand(values.shape) < fraction) | (partial < .22)
    if task == "details":
        mask.fill_(True)
    elif task == "wing":
        mask = (torch.arange(32)[None, None, None, :, None] >= 17).expand_as(target)
    elif task == "roof":
        cut = (labels == HOUSE).long()*3 + 3
        mask = (torch.arange(24)[None, :, None, None, None] >= cut[:, None, None, None, None]).expand_as(target)
    elif task is None:
        cut = (labels == HOUSE).long()*torch.randint(1, 6, (n,)) + 3
        roof = torch.arange(24)[None, :, None, None, None] >= cut[:, None, None, None, None]
        side = torch.arange(32)[None, None, None, :, None] >= torch.randint(13, 20, (n, 1, 1, 1, 1))
        mask = torch.where((partial >= .22) & (partial < .34), roof, mask)
        mask = torch.where((partial >= .34) & (partial < .46), side, mask)
    return target.masked_fill(mask, MASK), hint, kind, target


def stair_region(hint, target):
    # A stair flight punches through an otherwise solid plank floor.
    # Only the training objective sees the target openings. Include the
    # approach, support and headroom in a neighbourhood of each hole.
    holes = ((hint == 3) & (target == 0)).any(-1)
    return F.max_pool3d(holes.float()[:, None], (9, 3, 3), 1, (4, 1, 1))[:, 0].bool()


def loss_function(model, args, emphasize_stairs=False):
    noisy, hint, kind, target = args
    features = model.features(noisy, hint, kind)
    # Decode all patches containing a solid, plus a random sample of air.
    # This only economizes on the training loss. Inference predicts all cells.
    surface = (target != 0) | ((hint > 0) & (hint < MASK))
    retain = surface.any(-1) | (torch.rand(surface.shape[:-1]) < .035)
    x, expected, condition = features[retain], target[retain], hint[retain]
    logits = (model.decode(x).view(-1, 8, 12) + model.copy(condition)).view(-1, 12)
    error = F.cross_entropy(logits, expected.flatten(), reduction="none").view(-1, 8)
    # Retain strong supervision for additions, substitutions and removals.
    paired = condition < MASK
    # Empty patches are subsampled more aggressively than the empty
    # neighbours of walls. Compensate so free space still has a cost.
    empty = torch.where(surface[retain].any(-1, keepdim=True), .35, 1.7)
    weights = torch.where(expected == 0, empty, 1.)
    weights = torch.where(paired & (expected != condition), 1.6, weights)
    weights = torch.where(paired & (expected == condition) & (expected != 0), .55, weights)
    if emphasize_stairs:
        near = stair_region(hint, target)[retain].unsqueeze(-1)
        weights = torch.where(near, 8*weights, weights)
    weights *= (noisy[retain] == MASK)
    return (error*weights).sum()/weights.sum().clamp_min(1)


@torch.inference_mode()
def evaluate(net, data, limit):
    net.eval()
    family, volumes = data
    idx = torch.where(family == HOUSE)[0][:limit]
    results = {}
    for task in ("details", "roof", "wing"):
        counts = [0]*7
        for batch in idx.split(2):
            noisy, hint, kind, actual = corrupt(family[batch], volumes[batch], task)
            guess = net(noisy, hint, kind).argmax(-1)
            mask = noisy == MASK
            occupancy, true = guess != 0, actual != 0
            changed, expected = guess != hint, actual != hint
            values = [(occupancy & true & mask).sum(), ((occupancy | true) & mask).sum(),
                      ((guess == actual) & true & mask).sum(), (true & mask).sum(),
                      (changed & (guess == actual) & mask).sum(), (changed & mask).sum(), (expected & mask).sum()]
            counts = [a+b.item() for a, b in zip(counts, values)]
        a, b, c, d, e, f, g = counts
        result = {"occupied_iou": round(a/max(1, b), 4), "material_recall": round(c/max(1, d), 4)}
        if task == "details":
            result["edit_precision"] = round(e/max(1, f), 4)
            result["edit_recall"] = round(e/max(1, g), 4)
        results[task] = result
    return results


def train(args):
    path = args.data
    meta = json.loads((path/"lot.json").read_text())
    if tuple(meta["shape"]) != SHAPE or meta["families"] != ["cottage", "roundhouse", "stilt", "house"]:
        raise ValueError("Unexpected training corpus")
    validation = read(path, meta, "validation")
    available = meta["splits"]["train"]["counts"][HOUSE]
    large = bool(args.size or args.small)
    fresh = FreshLots(args) if args.fresh else None
    if fresh:
        if args.pairs:
            raise ValueError("A fresh stream cannot use the reduced pilot subset.")
        examples = (args.stop or args.steps)*args.batch
    else:
        examples = meta["splits"]["train"]["total"]
        first = examples-available
        families, volumes = read(path, meta, "train", first+args.pairs if args.pairs else None)
        if not (families[first:] == HOUSE).all() or not (0 <= args.pairs <= available):
            raise ValueError("Invalid paired subset")
    if not 0 < (args.stop or args.steps) <= args.steps:
        raise ValueError("Invalid stop step")
    net = LotModel()
    if large:
        # Keep the example and mask RNG stream identical to the pilot.
        with torch.random.fork_rng(devices=[]):
            torch.manual_seed(args.seed)
            net = LotModel(args.size, args.small)
    if args.no_floor_cycle:
        # A patch spans two blocks. The old y % 3 feature explicitly
        # marked a six-block repeat. Keep the shape, initial weights,
        # absolute coordinates and RNG identical in the control.
        net.grid[..., 3:].zero_()
    net = net.to(memory_format=torch.channels_last_3d)
    average = deepcopy(net).requires_grad_(False).eval()
    if large:
        optimizer = torch.optim.AdamW(net.parameters(), lr=.0005, fused=True)
        warmup = min(800, max(1, args.steps//10))
        def factor(step):
            if step < warmup:
                return .05+.95*step/warmup
            t = (step-warmup)/max(1, args.steps-warmup)
            return .1+.9*math.cos(t*math.pi/2)**2
        schedule = torch.optim.lr_scheduler.LambdaLR(optimizer, factor)
        if hasattr(net, "exchange"):
            print("Global tokens 48, width", net.exchange.width, "hidden", net.exchange.hidden, flush=True)
    else:
        optimizer = torch.optim.AdamW(net.parameters(), lr=.002)
        schedule = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, args.steps, eta_min=.00018)
    args.out.mkdir(parents=True, exist_ok=True)
    start = time.monotonic()
    print(examples, "training examples,", sum(p.numel() for p in net.parameters()), "parameters", flush=True)
    signature = (args.seed, args.steps, args.batch, args.size, args.pairs, args.small, fresh and fresh.seed)
    if args.no_orientations:
        signature += ("identity",)
    if args.no_floor_cycle:
        signature += ("no-floor-cycle",)
    if args.emphasize_stairs:
        signature += ("stairs-x8",)
    begin = 1
    resume = args.out/"state.pt"
    if args.resume:
        state = torch.load(resume, weights_only=True, map_location="cpu")
        if state["meta"] != meta or state["args"] != signature:
            raise ValueError("Training settings changed since last checkpoint.")
        net.load_state_dict(state["net"])
        average.load_state_dict(state["average"])
        optimizer.load_state_dict(state["optimizer"])
        schedule.load_state_dict(state["schedule"])
        torch.set_rng_state(state["rng"])
        begin = state["step"]+1
        del state
        print("Continuing with step", begin, flush=True)
    for step in range(begin, (args.stop or args.steps)+1):
        if fresh:
            sample = corrupt(*fresh[step], augmented=True)
        else:
            batch = torch.randint(examples, (args.batch,))
            # Keep the pilot-to-house ratio, steps and masks unchanged.
            if args.pairs:
                batch = torch.where(batch >= first, first+(batch-first)%args.pairs, batch)
            sample = corrupt(families[batch], volumes[batch])
        loss = loss_function(net, sample, args.emphasize_stairs)
        optimizer.zero_grad(set_to_none=True)
        loss.backward()
        nn.utils.clip_grad_norm_(net.parameters(), 1.)
        optimizer.step()
        schedule.step()
        with torch.no_grad():
            rate = max(.002 if large else .01, 1/step)
            torch._foreach_lerp_(list(average.parameters()), list(net.parameters()), rate)
            for frozen, parameter in zip(average.buffers(), net.buffers()):
                if frozen.is_floating_point():
                    frozen.lerp_(parameter, rate)
        if step%100 == 0 or step in (1, 10, 25, args.steps):
            if not torch.isfinite(loss):
                raise ValueError("Non-finite objective")
            print("Step %d loss %.4f after %.1fs" % (step, loss.item(), time.monotonic()-start), flush=True)
        if step in (500, 1500, 3000, args.steps, args.stop) or step%5000 == 0:
            sample_count = args.validation if step == (args.stop or args.steps) else 12
            scores = evaluate(average, validation, sample_count)
            print("Validation", sample_count, json.dumps(scores), flush=True)
            checkpoint = {"meta": meta, "model": average.state_dict(), "step": step, "validation": scores,
                          "pairs": args.pairs or available, "size": args.size,
                          "ema": .998 if large else .99, "small": args.small,
                          "floor_cycle": not args.no_floor_cycle,
                          "orientations": (1 if args.no_orientations else 8) if fresh else 2,
                          "fresh": fresh and fresh.seed,
                          "parameters": sum(p.numel() for p in net.parameters()),
                          "seed": args.seed, "steps": args.steps, "batch": args.batch}
            if args.emphasize_stairs:
                checkpoint["stair_weight"] = 8
            temp = args.out/"latest.tmp"
            torch.save(checkpoint, temp)
            temp.replace(args.out/"lot.pt")
            if large and step%5000 == 0:
                saved = args.out/f"lot-{step}.pt"
                if not saved.exists():
                    saved.hardlink_to(args.out/"lot.pt")
                print("EMA sample checkpoint", step, "ready", flush=True)
        if large and step%1000 == 0:
            temp = args.out/"resume.tmp"
            torch.save({"step": step, "meta": meta, "net": net.state_dict(),
                        "average": average.state_dict(), "optimizer": optimizer.state_dict(),
                        "schedule": schedule.state_dict(), "rng": torch.get_rng_state(),
                        "args": signature}, temp)
            temp.replace(resume)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("data", type=Path)
    parser.add_argument("out", type=Path)
    parser.add_argument("--steps", type=int, default=6000)
    parser.add_argument("--threads", type=int, default=5)
    parser.add_argument("--batch", type=int, default=4)
    parser.add_argument("--seed", type=int, default=121)
    parser.add_argument("--size", type=int, choices=(0, 10, 20, 30), default=0,
                        help="Target million parameters. Zero selects the 281k pilot.")
    parser.add_argument("--resume", action="store_true")
    parser.add_argument("--fresh", type=Path, help="Read the next newly generated training pairs at every update")
    parser.add_argument("--small", choices=("conv", "local", "attention"), help="Matched small controls for the attention test")
    parser.add_argument("--no-floor-cycle", action="store_true",
                        help="Remove the six-block vertical repeat from the positional inputs")
    parser.add_argument("--emphasize-stairs", action="store_true",
                        help="Increase the training penalty near stair openings by eight")
    parser.add_argument("--no-orientations", action="store_true",
                        help="Keep the fresh training pairs upright as supplied, leaving the RNG schedule unchanged")
    parser.add_argument("--validation", type=int, default=384)
    parser.add_argument("--pairs", type=int, default=0, help="Restrict training to the first N distinct house pairs")
    parser.add_argument("--stop", type=int, default=0, help="Stop early while preserving the full learning-rate schedule")
    args = parser.parse_args()
    if args.small and args.size:
        parser.error("Choose either a large capacity or a small control.")
    if args.no_orientations and not args.fresh:
        parser.error("The orientation control needs a fresh training stream.")
    torch.manual_seed(args.seed)
    torch.set_num_threads(args.threads)
    torch.set_float32_matmul_precision("highest")
    train(args)
