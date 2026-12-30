"""Export a paired voxel model and optional dense reference predictions."""
import argparse
import json
from pathlib import Path
import struct

import torch
from lot import LotModel, MASK, patches, read
from weights import floats


def ordered(model):
    def linear(layer):
        w = layer.weight
        if w.dim() == 5:
            w = w.permute(0, 2, 3, 4, 1).flatten(1)
        yield w.reshape(-1, 12, w.size(1)).transpose(1, 2)
        yield layer.bias if layer.bias is not None else w.new_zeros(w.size(0))
    def affine(layer):
        yield layer.weight
        yield layer.bias
    def global_context(layer):
        yield from linear(layer.encode)
        yield layer.position
        for mix in layer.layers:
            yield from affine(mix.norm1)
            yield from linear(mix.qkv)
            yield from linear(mix.mix)
            yield from affine(mix.norm2)
            yield from linear(mix.expand)
            yield from linear(mix.reduce)
        yield from affine(layer.norm)
        yield from linear(layer.decode)
    yield model.tokens.weight
    yield model.hint.weight
    yield model.kind.weight
    yield model.time.weight
    if model.grid[..., 3:].count_nonzero() == 0:
        # The legacy browser kernel supplies a six-block position code.
        # Zero its projection for exact equivalence to three zero inputs.
        with torch.no_grad():
            projection = model.input.weight.clone()
            projection[:, 51:] = 0
        yield projection.reshape(-1, 12, 54).transpose(1, 2)
        yield model.input.bias
    else:
        yield from linear(model.input)
    for conv, norm, _ in (model.local, model.vertical, model.down, model.middle, model.low, model.deep,
                          model.context, model.merge, model.project, model.detail, model.finish):
        if isinstance(norm, torch.nn.GroupNorm):
            yield from linear(conv)
            yield norm.weight
            yield norm.bias
        else:
            yield from linear(torch.nn.utils.fuse_conv_bn_eval(conv, norm))
        if conv is model.deep[0] and hasattr(model, "exchange"):
            yield from global_context(model.exchange)
    yield from linear(model.decode)
    yield model.copy.weight


@torch.inference_mode()
def reference(args, model, meta):
    # Compare all 196,608 x 12 logits on a fully masked lot, a redraw
    # with protected cells, and a partially detailed house with a hint.
    out = args.check
    out.mkdir(parents=True, exist_ok=True)
    _, grid = read(args.data, meta, "validation")
    grid = grid[[0, -2, -1]]
    noisy = grid.long() & 15
    noisy[0] = MASK
    noisy[1, :, :, 34:] = MASK
    noisy[2, torch.rand(noisy.shape[1:]) < .64] = MASK
    hint = grid.long() >> 4
    hint[:2] = MASK
    kind = torch.tensor([0, 3, 4])
    for i in range(3):
        result = model(patches(noisy[i]), patches(hint[i]), kind[i:i+1])
        scores = result.view(24, 32, 32, 2, 2, 2, 12).permute(0, 3, 1, 4, 2, 5, 6)
        (out / f"lot-{i}.bin").write_bytes(floats(scores))
    (out/"tokens.bin").write_bytes(bytes(noisy.flatten().tolist()))
    (out/"hint.bin").write_bytes(bytes(hint.flatten().tolist()))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("data", type=Path)
    parser.add_argument("checkpoint", type=Path)
    parser.add_argument("out", type=Path)
    parser.add_argument("--check", type=Path)
    args = parser.parse_args()
    torch.set_num_threads(3)
    torch.manual_seed(10)
    checkpoint = torch.load(args.checkpoint, map_location="cpu", weights_only=True)
    meta = json.loads((args.data/"lot.json").read_text())
    if meta != checkpoint["meta"]:
        raise ValueError("Corpus and weights do not match.")
    if checkpoint.get("pairs", meta["splits"]["train"]["counts"][3]) != meta["splits"]["train"]["counts"][3]:
        raise ValueError("A reduced-data checkpoint is for comparison only.")
    size, small = checkpoint.get("size", 0), checkpoint.get("small")
    net = LotModel(size, small).eval()
    net.load_state_dict(checkpoint["model"])
    info = dict(**meta, format="cinderwild-lot-1", step=checkpoint["step"])
    if size or small:
        # Distinguish the shape and label metadata of the validation
        # corpus from the fresh training stream in an exported model.
        info["architecture"] = size or {"conv": 1, "local": 2, "attention": 3}[small]
        info["parameters"] = sum(p.numel() for p in net.parameters())
        info["ema"] = checkpoint["ema"]
        if checkpoint.get("stair_weight"):
            info["stair_weight"] = checkpoint["stair_weight"]
        if not checkpoint.get("floor_cycle", True):
            info["floor_cycle"] = False
        if checkpoint.get("fresh"):
            info["splits"]["train"] = {"total": checkpoint["step"]*checkpoint["batch"],
                                       "stream": checkpoint["fresh"], "poses": checkpoint.get("orientations", 8)}
    header = json.dumps(info, separators=(",", ":")).encode()
    header += b" " * (-len(header) % 4)
    blob = b"".join(floats(tensor) for tensor in ordered(net))
    args.out.write_bytes(struct.pack("<I", len(header))+header+blob)
    print(args.out, checkpoint["step"], "steps,", len(blob), "weight bytes")
    if args.check:
        reference(args, net, meta)


if __name__ == "__main__":
    main()
