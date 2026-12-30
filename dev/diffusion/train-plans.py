"""Train an absorbing-mask denoiser conditioned on building captions."""
import argparse
import json
import re
from pathlib import Path

import torch
from torch import nn
from torch.nn import functional as F


def words(text):
    return re.findall(r"[a-z]+", text.lower())


def tensors(rows, vocabulary):
    targets = torch.tensor([row["plan"] for row in rows])
    captions = torch.zeros(len(rows), len(rows[0]["captions"]), len(vocabulary))
    index = {word: i for i, word in enumerate(vocabulary)}
    for i, row in enumerate(rows):
        for j, caption in enumerate(row["captions"]):
            captions[i, j, [index[word] for word in words(caption) if word in index]] = 1
    return targets, captions


def masked_states(targets, mask, sizes):
    return torch.cat([
        F.one_hot(targets[:, i].masked_fill(mask[:, i] | (targets[:, i]<0), size), size + 1)
        for i, size in enumerate(sizes)
    ], dim=1)


def export_layer(layer):
    return {
        "weights": [[round(value, 5) for value in row] for row in layer.weight.tolist()],
        "bias": [round(value, 5) for value in layer.bias.tolist()],
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("corpus", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--steps", type=int, default=2400)
    parser.add_argument("--caption-only", action="store_true",
                        help="Train a direct text-to-fields classifier as a baseline, without masked plan inputs")
    args = parser.parse_args()
    torch.set_num_threads(4)
    torch.manual_seed(2027)
    data = json.loads(args.corpus.read_text())
    sizes = data["sizes"]
    vocabulary = sorted({word for row in data["train"] for caption in row["captions"] for word in words(caption)})
    train, captions = tensors(data["train"], vocabulary)
    validation, descriptions = tensors(data["validation"], vocabulary)
    weights = torch.tensor([row.get("weight", 1.) for row in data["train"]])
    weighted = any("weight" in row for row in data["train"])
    state_width = 0 if args.caption_only else sum(sizes) + len(sizes)
    model = nn.Sequential(nn.Linear(state_width + len(vocabulary), 96),
                          nn.ReLU(), nn.Linear(96, 96), nn.ReLU(), nn.Linear(96, sum(sizes)))
    optim = torch.optim.AdamW(model.parameters(), lr=.002)
    for step in range(args.steps):
        indices = torch.multinomial(weights, 96, replacement=True) if weighted else torch.randint(len(train), (96,))
        targets = train[indices]
        text = captions[indices, torch.randint(captions.size(1), (len(indices),))]
        text = text * (torch.rand(len(indices), 1)>.08)
        if args.caption_only:
            mask = torch.ones_like(targets, dtype=torch.bool)
            inputs = text
        else:
            fraction = torch.where(torch.rand(len(indices), 1)<.25, 1., torch.rand(len(indices), 1))
            mask = torch.rand(targets.shape)<fraction
            inputs = torch.cat([text, masked_states(targets, mask, sizes)], dim=1)
        output = model(inputs).split(sizes, dim=1)
        losses = torch.stack([F.cross_entropy(logits, targets[:, i], reduction="none", ignore_index=-1)
                              for i, logits in enumerate(output)], dim=1)
        mask = mask & (targets>=0)
        loss = (losses * mask).sum() / mask.sum().clamp(min=1)
        optim.zero_grad()
        loss.backward()
        optim.step()
        if (step+1)%400==0 or step+1==args.steps:
            print(f"step {step+1}, cross entropy {loss.item():.3f}", flush=True)

    with torch.no_grad():
        masked = masked_states(validation, torch.ones_like(validation, dtype=torch.bool), sizes)
        for title, text in [("full caption", descriptions[:, -1]), ("no caption", torch.zeros_like(descriptions[:, -1]))]:
            outputs = model(text if args.caption_only else torch.cat([text, masked], dim=1)).split(sizes, dim=1)
            guessed = torch.stack([logits.argmax(1) for logits in outputs], dim=1)
            valid = validation>=0
            correct = (guessed==validation).float()
            print(f"Held-out plan fields with {title}: {correct[valid].mean().item():.1%}")
            rates = correct.sum(0) / valid.sum(0).clamp(min=1)
            print("Per field:", ", ".join(f"{field:.1%}" for field in rates.tolist()))
    weights = [export_layer(layer) for layer in model if isinstance(layer, nn.Linear)]
    model_format = "cinderwild-caption-classifier-1" if args.caption_only else "cinderwild-caption-denoiser-1"
    exported = {"format": model_format, "sizes": sizes,
                "vocabulary": vocabulary, "layers": weights}
    if "source" in data:
        exported.update(source=data["source"], fields=data["fields"])
    prefix = "export default " if args.output.suffix==".js" else ""
    args.output.write_text(prefix + json.dumps(exported, separators=(",", ":")) + "\n")


if __name__=="__main__":
    main()
