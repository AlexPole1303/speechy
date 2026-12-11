"""Deterministic microphone augmentation used only with original training and validation speakers."""

import base64
import hashlib
import io
import json
from pathlib import Path
import subprocess
import wave
import numpy as np

VERSION = "mic-channels-v1"


def simulated_microphone(samples, uid, channel):
    rng = np.random.default_rng(
        int.from_bytes(
            hashlib.sha256((VERSION + uid + str(channel)).encode()).digest()[:8],
            "little",
        )
    )
    x = samples.astype(float) / 32768
    n = len(x)
    hz = np.fft.rfftfreq(n, 1 / 16000)
    # Smooth frequency response, room reflections, gain control and background reflect capture conditions only.
    low = rng.uniform(55, 180)
    high = rng.uniform(3000, 6700)
    tilt = rng.uniform(-5, 5)
    band = (hz / np.sqrt(hz**2 + low**2)) / np.sqrt(1 + (hz / high) ** 6)
    band *= 10 ** (tilt * np.clip(np.log2(np.maximum(100, hz) / 1150), -3, 3) / 20)
    y = np.fft.irfft(np.fft.rfft(x) * band, n=n)
    delay = int(rng.uniform(0.009, 0.038) * 16000)
    echo = rng.uniform(0.035, 0.18)
    y[delay:] += echo * y[:-delay].copy()
    step = 320
    rms = np.array([np.sqrt(np.mean(y[i : i + step] ** 2)) for i in range(0, n, step)])
    env = np.convolve(
        np.pad(rms, (2, 2), mode="edge"), np.array([1, 2, 3, 2, 1]) / 9, mode="valid"
    )
    envelope = np.interp(np.arange(n), np.arange(len(env)) * step + step // 2, env)
    power = rng.uniform(-0.05, 0.60)
    multipliers = np.clip(
        (np.maximum(envelope, 0.001) / max(np.quantile(env, 0.82), 0.001)) ** -power,
        0.5,
        3.2,
    )
    y *= multipliers
    noise = rng.normal(size=n)
    noise = np.fft.irfft(np.fft.rfft(noise) / np.sqrt(1 + (hz / 2400) ** 2), n=n)
    level = np.sqrt(np.mean(y * y)) / 10 ** (rng.uniform(22.0, 39.0) / 20)
    y += noise * (level / max(0.001, np.std(noise)))
    y *= rng.uniform(0.35, 0.91) / max(np.max(np.abs(y)), 0.001)
    return np.round(np.clip(y, -1, 1) * 32767).astype("<i2").tobytes()


def channel_cache(args, data, clean_features, root):
    signature = hashlib.sha256(
        (
            clean_features.name
            + VERSION
            + hashlib.sha256(Path(__file__).read_bytes()).hexdigest()
        ).encode()
    ).hexdigest()[:16]
    path = args.cache / ("channels-" + signature + ".ndjson")
    if path.exists():
        return path
    temp = path.with_suffix(".partial")
    worker = subprocess.Popen(
        [args.node, str(root / "tooling/train-pronunciation-features.mjs")],
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        text=True,
        bufsize=1,
    )
    import zipfile

    with (
        zipfile.ZipFile(args.cache / "source.zip") as archive,
        temp.open("w") as stream,
    ):
        for uid, item in data.items():
            if item["split"] == "test":
                continue
            with wave.open(io.BytesIO(archive.read(item["path"])), "rb") as wave_file:
                raw = np.frombuffer(
                    wave_file.readframes(wave_file.getnframes()), dtype="<i2"
                )
            for k in range(2):
                identifier = uid + "@" + str(k)
                pcm = simulated_microphone(raw, uid, k)
                worker.stdin.write(
                    json.dumps(
                        {
                            "id": identifier,
                            "reference": item["reference"],
                            "pcm": base64.b64encode(pcm).decode(),
                        }
                    )
                    + "\n"
                )
                worker.stdin.flush()
                line = worker.stdout.readline()
                if not line:
                    raise RuntimeError("Microphone feature worker failed")
                stream.write(line)
    worker.stdin.close()
    if worker.wait():
        raise RuntimeError("Microphone augmentation failed")
    temp.replace(path)
    return path
