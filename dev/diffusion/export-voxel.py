"""Pack a trained voxel or room repair network for the browser's WebAssembly kernels."""
import argparse
import json
from pathlib import Path
import struct

import torch
from torch.nn import functional as F
from pilot import Denoiser
from weights import floats


def packed(matrix):
    # The SIMD kernels process twelve output channels in each inner loop.
    return matrix.reshape(-1, 12, matrix.size(1)).transpose(1, 2)


def pack_repair(net):
    def conv(layer):
        yield packed(layer.weight.permute(0, 2, 3, 1).flatten(1))
        yield layer.bias
    yield net.tokens.weight
    yield net.family.weight
    yield from conv(net.input)
    for layer, norm, _ in net.layers:
        yield from conv(torch.nn.utils.fuse_conv_bn_eval(layer, norm))
    yield from conv(net.output)


def pack(state):
    def conv(key):
        w = state[key + ".weight"].permute(0, 2, 3, 4, 1).flatten(1)
        yield packed(w)
        yield state[key + ".bias"]

    def block(key):
        yield from conv(key + ".0")
        yield state[key + ".1.weight"]
        yield state[key + ".1.bias"]

    for name in ("tokens.weight", "family.weight", "time.0.weight", "time.0.bias",
                 "time.2.weight", "time.2.bias"):
        yield state[name]
    yield from conv("patch")
    yield from block("local")
    yield from conv("down")
    yield from block("middle")
    yield from conv("context.0")
    yield from block("context.1")
    yield from block("merge")
    yield from block("refine")
    w = state["unpatch.weight"].permute(2, 3, 4, 1, 0).reshape(56, 24)
    yield packed(F.pad(w, (0, 0, 0, 4)))
    yield F.pad(state["unpatch.bias"].repeat(8), (0, 4))


@torch.inference_mode()
def references(model, folder, repair):
    # Compare every logit, including edge cells, across three mask patterns.
    folder.mkdir(parents=True, exist_ok=True)
    tokens = torch.randint(7, (3, 24, 32, 32))
    tokens[0] = 0 if repair else 7
    tokens[1, :, :, 18:] = 0 if repair else 7
    tokens[2, torch.rand(24, 32, 32) < .27] = 0 if repair else 7
    logits = model(tokens, torch.arange(3), (tokens == 7).float().mean((1, 2, 3)))
    (folder / "tokens.bin").write_bytes(bytes(tokens.flatten().tolist()))
    (folder / "logits.bin").write_bytes(floats(logits.permute(0, 2, 3, 4, 1)))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("data", type=Path)
    parser.add_argument("checkpoint", type=Path)
    parser.add_argument("out", type=Path)
    parser.add_argument("--check", type=Path, help="Write PyTorch reference tensors outside the website")
    args = parser.parse_args()
    torch.set_num_threads(4)
    torch.manual_seed(420)
    checkpoint = torch.load(args.checkpoint, map_location="cpu", weights_only=True)
    meta = json.loads((args.data / "corpus.json").read_text())
    if checkpoint["meta"] != meta or meta["shape"] != [24, 32, 32] or len(meta["materials"]) != 7:
        raise ValueError("Mismatched voxel corpus")
    if meta["families"] != ["cottage", "roundhouse", "stilt"]:
        raise ValueError("Unexpected family order")
    repair = "output.bias" in checkpoint["model"]
    if repair:
        from repair import ColumnRepair
        model = ColumnRepair(9).eval()
        model.load_state_dict(checkpoint["model"])
        info = dict(format="cinderwild-repair-1", step=checkpoint["step"], parent=checkpoint["parent"], **meta)
        tensors = pack_repair(model)
    else:
        model = Denoiser(meta["shape"], 7, 3).eval()
        model.load_state_dict(checkpoint["model"])
        examples = json.loads((args.data / "references.json").read_text())
        seeds = [[row["seed"] for row in examples if row["family"] == name] for name in meta["families"]]
        info = dict(format="cinderwild-voxel-1", step=checkpoint["step"], seeds=seeds, **meta)
        tensors = pack(checkpoint["model"])
    header = json.dumps(info, separators=(",", ":")).encode()
    header += b" " * (-len(header) % 4)
    blob = b"".join(floats(tensor) for tensor in tensors)
    args.out.write_bytes(struct.pack("<I", len(header)) + header + blob)
    print(f"Training step {checkpoint['step']}, {len(blob)} packed weight bytes")
    if args.check:
        references(model, args.check, repair)


if __name__ == "__main__":
    main()
