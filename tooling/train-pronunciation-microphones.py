#!/usr/bin/env python3
"""Evaluate cross-microphone stability on paired VCTK captures, without publishing any voice or per-speaker scores."""

import argparse
import base64
import hashlib
import json
from pathlib import Path
import subprocess
import wave
import numpy as np

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("manifest", type=Path)
parser.add_argument("--weights", type=Path)
parser.add_argument("--node", default="node")
parser.add_argument(
    "--report", type=Path, default=root / "docs/pronunciation-model-microphones.json"
)
args = parser.parse_args()
manifest = args.manifest.resolve()
pairs = json.loads(manifest.read_text())
sha = hashlib.sha256(manifest.read_bytes()).hexdigest()
if sha not in {
    "55b8a78a0fe67222c86a296757e57bfeb99ba8182890072710ca9ba08a8b2726",
    "7655da1e7d4927963ccb9f1b61556e172befa9535959d83ed7f02be87683b719",
}:
    raise ValueError("Unexpected VCTK paired selection")
names = ["fluency", "accuracy", "prosody"]
values = []
withheld = 0
worker = subprocess.Popen(
    [args.node, str(root / "tooling/train-pronunciation-verify.mjs")]
    + ([str(args.weights)] if args.weights else []),
    stdin=subprocess.PIPE,
    stdout=subprocess.PIPE,
    text=True,
    bufsize=1,
)
for pair in pairs:
    scored = []
    for key in ["mic1", "mic2"]:
        path = manifest.parent / pair[key]
        if hashlib.sha256(path.read_bytes()).hexdigest() != path.stem:
            raise ValueError("Invalid waveform hash")
        with wave.open(str(path), "rb") as wav:
            assert (
                wav.getframerate() == 16000
                and wav.getsampwidth() == 2
                and wav.getnchannels() == 1
            )
            pcm = wav.readframes(wav.getnframes())
        worker.stdin.write(
            json.dumps(
                {"pcm": base64.b64encode(pcm).decode(), "reference": pair["reference"]}
            )
            + "\n"
        )
        worker.stdin.flush()
        response = json.loads(worker.stdout.readline())
        scored.append(
            [response["scores"][t] for t in names] if response["available"] else None
        )
    if None in scored:
        withheld += 1
    else:
        values.append(scored)
worker.stdin.close()
if worker.wait():
    raise RuntimeError("Node scorer failed")
model_file = args.weights or root / "server/pronunciation-weights.json"
result = {
    "modelSha256": hashlib.sha256(model_file.read_bytes()).hexdigest(),
    "evaluation": "same reading with simultaneous microphones, score scale 0–100",
    "source": "https://doi.org/10.7488/ds/2645",
    "manifestSha256": sha,
    "pairs": len(pairs),
    "speakers": len(pairs),
    "distinctPrompts": len(set(x["reference"] for x in pairs)),
    "groups": len(set(x["group"] for x in pairs)),
    "withheldPairs": withheld,
    "headDifference": {},
}
delta = np.abs(np.array(values)[:, 0, :] - np.array(values)[:, 1, :])
for i, t in enumerate(names):
    result["headDifference"][t] = {
        "meanAbsolute": round(float(delta[:, i].mean()), 2),
        "medianAbsolute": float(np.median(delta[:, i])),
        "largestAbsolute": int(delta[:, i].max()),
    }
args.report.write_text(json.dumps(result, indent=2) + "\n")
print(json.dumps(result, indent=2))
