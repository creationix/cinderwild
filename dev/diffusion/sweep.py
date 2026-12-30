"""Render the selectable settings in the workshop's diffusion controls."""

import argparse
import json
from pathlib import Path
from types import SimpleNamespace

import torch

from pilot import sample


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("corpus", type=Path)
    parser.add_argument("model", type=Path)
    parser.add_argument("out", type=Path)
    args = parser.parse_args()
    torch.set_num_threads(6)
    meta = json.loads((args.corpus / "corpus.json").read_text())
    seeds = [31, 42, 73, 106]
    temperatures = [.45, .60, .90]
    modes = ["whole", "wing"]
    args.out.mkdir(parents=True, exist_ok=True)
    for mode in modes:
        for seed in seeds:
            for index, temperature in enumerate(temperatures):
                folder = args.out / f"{mode}-{seed}-{index}"
                sample(SimpleNamespace(corpus=args.corpus, model=args.model, out=folder, mode=mode,
                                       seed=seed, temperature=temperature, steps=32, per_family=1,
                                       sampler="auto", air_bias=None), meta)
    settings = {"seeds": seeds, "temperatures": temperatures, "modes": modes,
                "families": meta["families"], "labels": meta["labels"]}
    (args.out / "settings.json").write_text(json.dumps(settings) + "\n")


if __name__ == "__main__":
    main()
