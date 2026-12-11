#!/usr/bin/env python3
"""Train Speechy's pronunciation assessor from the pinned SpeechOcean762 adult recordings."""

import argparse
import base64
import gzip
import hashlib
import io
import importlib.util
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
import wave
import zipfile

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
REV = "613968e3b0b789fc33936fb5eba1973176ba7d11"
CMU = "74790861f652b15e4ac49015a90074ad62a27690"
SOURCE_SHA = "7a38094f75a6e4bb36d182f0a6658626f23eeca573346fc59d9085abf49bb6c5"
DICT_SHA = "81917843c7f44ce2b094ac63873c2c7a4cf802040792c455ba3ca406891c3d22"
TARGETS = ["fluency", "accuracy", "prosody"]
SOURCE_LABELS = ["fluency", "accuracy", "prosodic"]
BASELINE = [
    "referenceWords",
    "secondsPerWord",
    "activeSecondsPerWord",
    "pauseRatio",
    "gapsPerWord",
    "longestGap",
]


def sha(path):
    with open(path, "rb") as data:
        return hashlib.file_digest(data, "sha256").hexdigest()


def download(url, path, digest):
    if not path.exists():
        temp = path.with_suffix(".download")
        subprocess.run(
            ["curl", "-fLsS", "--retry", "3", url, "-o", str(temp)], check=True
        )
        temp.replace(path)
    if sha(path) != digest:
        raise ValueError(f"Unexpected SHA-256 for {path.name}")


def prepare_dictionary(path, output):
    """The phonetic coach and the acoustic model use the same pinned CMUdict artifact."""
    if output.exists():
        if hashlib.sha256(gzip.decompress(output.read_bytes())).hexdigest() != DICT_SHA:
            raise ValueError("The runtime pronunciation dictionary is a different revision")
        return
    output.write_bytes(gzip.compress(path.read_bytes(), compresslevel=9, mtime=0))


def corpus(z):
    base = z.namelist()[0]

    def mapping(kind, name):
        return dict(
            line.split(maxsplit=1)
            for line in z.read(base + kind + "/" + name).decode().splitlines()
        )

    expert = json.loads(z.read(base + "resource/scores-detail.json"))
    data = {}
    speakers = {}
    for partition in ("train", "test"):
        ages = mapping(partition, "spk2age")
        gender = mapping(partition, "spk2gender")
        lines = mapping(partition, "text")
        wavs = mapping(partition, "wav.scp")
        for uid, speaker in sorted(mapping(partition, "utt2spk").items()):
            if int(ages[speaker]) < 18:
                continue
            if speaker in speakers and speakers[speaker] != partition:
                raise RuntimeError("Published train and test share a speaker")
            speakers[speaker] = partition
            label = expert[uid]
            target = [float(np.mean(label[key])) for key in SOURCE_LABELS]
            data[uid] = {
                "id": uid,
                "speaker": speaker,
                "age": int(ages[speaker]),
                "gender": gender[speaker],
                "official": partition,
                "reference": lines[uid],
                "path": base + wavs[uid],
                "target": target,
            }
    # Deterministic validation selection, independent of all outcomes.
    ranked = sorted(
        (s for s, p in speakers.items() if p == "train"),
        key=lambda s: hashlib.sha256(
            ("speechy-adult-validation-v1/" + s).encode()
        ).hexdigest(),
    )
    held = set(ranked[: round(0.2 * len(ranked))])
    splits = {"train": [], "valid": [], "test": []}
    for uid, item in data.items():
        part = (
            "test"
            if item["official"] == "test"
            else "valid"
            if item["speaker"] in held
            else "train"
        )
        item["split"] = part
        splits[part].append(uid)
    return data, splits


def extract(z, data, cache, node):
    digest = hashlib.sha256(
        (
            sha(ROOT / "server/pronunciation-features.js")
            + sha(ROOT / "tooling/train-pronunciation-features.mjs")
            + SOURCE_SHA
        ).encode()
    ).hexdigest()[:16]
    output = cache / ("features-" + digest + ".ndjson")
    if output.exists():
        return output
    temp = output.with_suffix(".partial")
    worker = subprocess.Popen(
        [node, str(ROOT / "tooling/train-pronunciation-features.mjs")],
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        text=True,
        bufsize=1,
    )
    with temp.open("w") as stream:
        for i, (uid, item) in enumerate(data.items()):
            with wave.open(io.BytesIO(z.read(item["path"])), "rb") as source:
                assert (
                    source.getframerate() == 16000
                    and source.getsampwidth() == 2
                    and source.getnchannels() == 1
                )
                pcm = base64.b64encode(source.readframes(source.getnframes())).decode()
            worker.stdin.write(
                json.dumps({"id": uid, "reference": item["reference"], "pcm": pcm})
                + "\n"
            )
            worker.stdin.flush()
            line = worker.stdout.readline()
            if not line:
                raise RuntimeError("Node acoustic worker stopped")
            stream.write(line)
            if (i + 1) % 400 == 0:
                print("Extracted", i + 1, "adult utterances", flush=True)
    worker.stdin.close()
    if worker.wait() != 0:
        raise RuntimeError("Feature extraction failed")
    temp.replace(output)
    return output


def standardized(x, fit):
    center, scale = x[fit].mean(axis=0), np.maximum(0.001, x[fit].std(axis=0))
    return np.clip((x - center) / scale, -5, 5), center, scale


def rank(a):
    order = np.argsort(a, kind="stable")
    result = np.empty(len(a))
    i = 0
    while i < len(order):
        j = i + 1
        while j < len(order) and a[order[j]] == a[order[i]]:
            j += 1
        result[order[i:j]] = (i + j - 1) / 2
        i = j
    return result


def correlation(a, b):
    a = a - a.mean()
    b = b - b.mean()
    divisor = np.linalg.norm(a) * np.linalg.norm(b)
    return float(a @ b / divisor) if divisor > 1e-8 else 0.0


def metrics(target, predicted):
    return {
        "mae": round(float(np.abs(target - predicted).mean()), 4),
        "rmse": round(float(np.mean((target - predicted) ** 2) ** 0.5), 4),
        "pearson": round(correlation(target, predicted), 4),
        "spearman": round(correlation(rank(target), rank(predicted)), 4),
    }


def as_list(a):
    return np.round(a, 8).tolist()


def fit_model(x, names, y, tr, va, allow_kernel, stability=None):
    z, center, scale = standardized(x, tr)
    rng = np.random.default_rng(762)
    n = len(names)
    hidden = 160
    unit = rng.standard_normal((n, hidden)) / np.sqrt(n)
    phases = rng.uniform(-np.pi, np.pi, hidden)
    best = None
    for wave_scale in [0, 0.8, 1.65] if allow_kernel else [0]:
        parts = [z, 0.25 * z**2]
        if wave_scale:
            parts.append(0.35 * np.cos(z @ (unit * wave_scale) + phases))
        design = np.column_stack(parts)
        x_train = design[tr]
        mx = x_train.mean(axis=0)
        my = y[tr].mean(axis=0)
        xe = x_train - mx
        gram = xe.T @ xe
        cross = xe.T @ (y[tr] - my)
        if stability:
            original, replica = stability[0]
            diff = design[original] - design[replica]
            gram += 2.0 * (diff.T @ diff)
        for ridge in [1.0, 8.0, 35.0, 100.0]:
            weights = np.linalg.solve(gram + np.eye(gram.shape[0]) * ridge, cross)
            offset = my - mx @ weights
            predicted = np.clip(design @ weights + offset, 0, 10)
            loss = float(np.abs(y[va] - predicted[va]).mean())
            if stability:
                original, replica = stability[1]
                loss += 0.6 * float(
                    np.abs(predicted[original] - predicted[replica]).mean()
                )
            if best is None or loss < best[0]:
                model = {
                    "features": names,
                    "center": as_list(center),
                    "scale": as_list(scale),
                    "waveScale": wave_scale,
                    "ridge": ridge,
                    "weights": as_list(weights),
                    "offset": as_list(offset),
                }
                if wave_scale:
                    model.update(
                        {
                            "frequency": as_list(unit * wave_scale),
                            "phase": as_list(phases),
                        }
                    )
                best = (loss, model, predicted)
    return best[1], best[2]


def interval_by_speaker(y, pred, baseline, speaker_ids):
    names = sorted(set(speaker_ids))
    clusters = [np.flatnonzero(speaker_ids == name) for name in names]
    rng = np.random.default_rng(762)
    values = []
    for _ in range(1200):
        indices = np.concatenate(
            [clusters[j] for j in rng.integers(len(names), size=len(names))]
        )
        a = y[indices]
        p = pred[indices]
        b = baseline[indices]
        values.append([correlation(a, p), float(np.mean(abs(a - b) - abs(a - p)))])
    return {
        "pearson95": as_list(np.quantile(values, [0.025, 0.975], axis=0)[:, 0]),
        "maeGainOverTiming95": as_list(
            np.quantile(values, [0.025, 0.975], axis=0)[:, 1]
        ),
    }


def serving_check(args, data, ids, predictions):
    if args.output.resolve() != (ROOT / "server").resolve():
        raise ValueError(
            "--verify-serving loads the model from the application server directory"
        )
    worker = subprocess.Popen(
        [args.node, str(ROOT / "tooling/train-pronunciation-verify.mjs")],
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        text=True,
        bufsize=1,
    )
    matches = 0
    variants = {}
    audio_sha = set()
    with zipfile.ZipFile(args.cache / "source.zip") as archive:
        for uid, item in data.items():
            with wave.open(io.BytesIO(archive.read(item["path"])), "rb") as source:
                pcm = source.readframes(source.getnframes())
            digest = hashlib.sha256(pcm).digest()
            if digest in audio_sha:
                raise ValueError("Duplicate adult PCM waveform detected")
            audio_sha.add(digest)
            if uid not in predictions:
                continue
            worker.stdin.write(
                json.dumps(
                    {
                        "reference": item["reference"],
                        "pcm": base64.b64encode(pcm).decode(),
                    }
                )
                + "\n"
            )
            worker.stdin.flush()
            result = json.loads(worker.stdout.readline())
            expected = np.floor(10 * predictions[uid] + 0.5).astype(int).tolist()
            if (
                not result.get("available")
                or [result["scores"][t] for t in TARGETS] != expected
            ):
                raise AssertionError(
                    f"Production parity mismatch at {uid}: {result.get('scores')} vs {expected}"
                )
            matches += 1
            align = result["alignment"]
            variants[align] = variants.get(align, 0) + 1
    worker.stdin.close()
    if worker.wait() or matches != len(ids):
        raise RuntimeError("Serving verification did not finish")
    return {
        "matchingHeldoutClips": matches,
        "matchingQuantizedScores": matches * len(TARGETS),
        "alignment": variants,
        "uniqueAdultPcmHashes": len(audio_sha),
    }


def stored_predict(model, rows):
    z = np.clip(
        (np.array([[v[k] for k in model["features"]] for v in rows]) - model["center"])
        / model["scale"],
        -5,
        5,
    )
    terms = [z, 0.25 * z**2]
    if model["waveScale"]:
        terms.append(0.35 * np.cos(z @ model["frequency"] + model["phase"]))
    return np.clip(np.column_stack(terms) @ model["weights"] + model["offset"], 0, 10)


def channel_variant(
    args,
    data,
    clean_features,
    clean_rows,
    clean_phones,
    raw_model,
    full_model,
    use_phones,
    raw_names,
    names,
    clean_pred,
):
    spec = importlib.util.spec_from_file_location(
        "pronunciation_channels", ROOT / "tooling/train-pronunciation-channels.py"
    )
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    augmented = module.channel_cache(args, data, clean_features, ROOT)
    token = hashlib.sha256(
        (
            augmented.name
            + sha(clean_phones)
            + sha(ROOT / "tooling/train-pronunciation-align.mjs")
        ).encode()
    ).hexdigest()[:16]
    aligned_path = args.cache / ("channel-align-" + token + ".ndjson")
    if not aligned_path.exists():
        subprocess.run(
            [
                args.node,
                str(ROOT / "tooling/train-pronunciation-align.mjs"),
                str(augmented),
                str(clean_phones),
                str(aligned_path),
            ],
            check=True,
        )
    additional = {v.pop("id"): v for v in map(json.loads, aligned_path.open())}
    rows = list(clean_rows)
    for r in map(json.loads, augmented.open()):
        if "features" in r:
            rows.append((r["id"], {**r["features"], **additional[r["id"]]}))
    keys = [key for key, v in rows]
    references = [key.split("@")[0] for key in keys]
    values = [v for key, v in rows]
    lengths = len(clean_rows)
    index = {key: i for i, key in enumerate(keys)}
    train = np.array([data[uid]["split"] == "train" for uid in references])
    validation = np.array(
        [
            data[uid]["split"] == "valid" and "@" not in key
            for key, uid in zip(keys, references)
        ]
    )
    y = np.array([data[k]["target"] for k in references])
    coverage = np.array([v["phoneCoverage"] > 0 for v in values])[:, None]

    def paired(partition):
        replicas = np.array(
            [
                i
                for i, k in enumerate(keys)
                if "@" in k and data[references[i]]["split"] == partition
            ]
        )
        return np.array([index[references[i]] for i in replicas]), replicas

    pairs = [paired("train"), paired("valid")]

    def candidate(columns):
        x = np.array([[v[k] for k in columns] for v in values])
        return fit_model(x, columns, y, train, validation, True, pairs)

    rmod, rpred = candidate(raw_names)
    fmod, fpred = candidate(names)
    a, b = pairs[1]

    def head_loss(pred):
        return np.mean(
            np.abs(pred[validation] - y[validation]), axis=0
        ) + 0.6 * np.mean(np.abs(pred[a] - pred[b]), axis=0)

    prefer = head_loss(fpred) < head_loss(rpred)
    prediction = np.where(prefer & coverage, fpred, rpred)
    old = np.where(
        use_phones & coverage,
        stored_predict(full_model, values),
        stored_predict(raw_model, values),
    )

    def measure(pr):
        return {
            "cleanValidationMae": float(np.abs(pr[validation] - y[validation]).mean()),
            "simulatedChannelDifference": float(np.abs(pr[a] - pr[b]).mean()),
        }

    before, after = measure(old), measure(prediction)
    accepted = (
        after["cleanValidationMae"] <= before["cleanValidationMae"] * 1.05
        and after["simulatedChannelDifference"]
        <= before["simulatedChannelDifference"] * 0.80
    )
    audit = {
        "trainingReplicas": len(pairs[0][0]),
        "validationReplicas": len(a),
        "selection": "clean validation MAE within 5% of v1 and simulated validation microphone change reduced by at least 20%",
        "cleanModel": before,
        "invarianceModel": after,
        "accepted": accepted,
        "consistencyPenalty": 2,
        "validationStabilityWeight": 0.6,
    }
    print("Microphone candidate decision", json.dumps(audit), flush=True)
    if not accepted:
        return (
            raw_model,
            full_model,
            use_phones,
            stored_predict(raw_model, values[:lengths]),
            stored_predict(full_model, values[:lengths]),
            clean_pred,
            audit,
        )
    return (
        rmod,
        fmod,
        prefer,
        rpred[:lengths],
        fpred[:lengths],
        prediction[:lengths],
        audit,
    )


def train(args, data, splits, features_file):
    token = hashlib.sha256(
        (
            features_file.name
            + sha(ROOT / "server/pronunciation-phones.js")
            + sha(ROOT / "tooling/train-pronunciation-phones.mjs")
            + sha(args.cache / "split.json")
            + DICT_SHA
        ).encode()
    ).hexdigest()[:16]
    phone_file = args.cache / ("phones-" + token + ".json")
    aligned_file = args.cache / ("aligned-" + token + ".ndjson")
    if not phone_file.exists() or not aligned_file.exists():
        subprocess.run(
            [
                args.node,
                str(ROOT / "tooling/train-pronunciation-phones.mjs"),
                str(features_file),
                str(args.cache / "split.json"),
                str(phone_file),
                str(aligned_file),
            ],
            check=True,
        )
    aligned = {v.pop("id"): v for v in map(json.loads, aligned_file.open())}
    observations = {}
    rejected = {}
    rows = []
    for raw in map(json.loads, features_file.open()):
        uid = raw["id"]
        if "reason" in raw:
            rejected[raw["reason"]] = rejected.get(raw["reason"], 0) + 1
            continue
        observations[uid] = raw["observations"]
        rows.append((uid, {**raw["features"], **aligned[uid]}))
    names = list(rows[0][1])
    raw_names = [n for n in names if not n.startswith("phone")]
    uid = [k for k, _ in rows]
    y = np.array([data[k]["target"] for k in uid])
    speaker_ids = np.array([data[k]["speaker"] for k in uid])
    partition = np.array([data[k]["split"] for k in uid])
    tr = partition == "train"
    va = partition == "valid"
    te = partition == "test"
    assert (
        len(set(speaker_ids[tr]) & set(speaker_ids[te])) == 0
        and len(set(speaker_ids[va]) & set(speaker_ids[te])) == 0
    )
    select = lambda columns: np.array([[r[k] for k in columns] for _, r in rows])
    timing, pred_time = fit_model(select(BASELINE), BASELINE, y, tr, va, False)
    raw_model, pred_raw = fit_model(select(raw_names), raw_names, y, tr, va, True)
    full_model, pred_full = fit_model(select(names), names, y, tr, va, True)
    # Compare the feature sets ONLY on validation, independently for each trait.
    raw_error = np.abs(pred_raw[va] - y[va]).mean(axis=0)
    full_error = np.abs(pred_full[va] - y[va]).mean(axis=0)
    use_phones = full_error < raw_error
    coverage = np.array([bool(row["phoneCoverage"]) for _, row in rows])
    pred = np.where(use_phones & coverage[:, None], pred_full, pred_raw)
    pred_mean = np.broadcast_to(y[tr].mean(axis=0), y.shape)
    channel_audit = None
    if args.channel_robust:
        raw_model, full_model, use_phones, pred_raw, pred_full, pred, channel_audit = (
            channel_variant(
                args,
                data,
                features_file,
                rows,
                phone_file,
                raw_model,
                full_model,
                use_phones,
                raw_names,
                names,
                pred,
            )
        )
    version = "v2" if channel_audit and channel_audit["accepted"] else "v1"
    package = {
        "id": "speechy-pronunciation-adult-en-" + version,
        "sampleRate": 16000,
        "rangeWords": [4, 10],
        "targets": TARGETS,
        "usePhones": dict(zip(TARGETS, [bool(v) for v in use_phones])),
        "phones": json.loads(phone_file.read_text()),
        "acoustic": raw_model,
        "aligned": full_model,
    }
    path = args.output / "pronunciation-weights.json"
    path.write_text(json.dumps(package, separators=(",", ":"), allow_nan=False) + "\n")
    report = {
        "source": REV,
        "archiveSha256": SOURCE_SHA,
        "dictionary": CMU,
        "dictionarySha256": DICT_SHA,
        "modelSha256": sha(path),
        "labels": "mean of the 5 independent sentence-level expert ratings, original scale 0–10",
        "seed": 762,
        "partitions": {
            p: {
                "recordings": int((partition == p).sum()),
                "distinctSpeakers": len(set(speaker_ids[partition == p])),
            }
            for p in splits
        },
        "featureRejections": rejected,
        "validationChoosesAlignment": package["usePhones"],
        "models": {},
        "headDetails": {},
        "recordingOverlap": {},
        "slices": {},
        "heldoutAgeRange": [],
    }
    fitted_text = {
        data[k]["reference"].casefold().strip()
        for k in uid
        if data[k]["split"] in ("train", "valid")
    }
    novel = np.array(
        [data[k]["reference"].casefold().strip() not in fitted_text for k in uid]
    )
    male = np.array([data[k]["gender"] == "m" for k in uid])
    speaker_test = speaker_ids[te]
    report["recordingOverlap"] = {
        "testNewPrompt": int((te & novel).sum()),
        "testRepeatedPrompt": int((te & ~novel).sum()),
    }
    report["heldoutAgeRange"] = [
        min(data[k]["age"] for k in uid if data[k]["split"] == "test"),
        max(data[k]["age"] for k in uid if data[k]["split"] == "test"),
    ]
    for label, model, vals in [
        ("mean", None, pred_mean),
        ("timing", timing, pred_time),
        ("acoustic", raw_model, pred_raw),
        ("aligned", full_model, pred_full),
        ("selected", None, pred),
    ]:
        report["models"][label] = {
            part: {
                name: metrics(y[use, i], vals[use, i]) for i, name in enumerate(TARGETS)
            }
            for part, use in [("validation", va), ("test", te)]
        }
        if model:
            report["models"][label]["settings"] = {
                k: model[k] for k in ("ridge", "waveScale")
            }
    for i, name in enumerate(TARGETS):
        target = y[te, i].copy()
        observed = pred[te, i].copy()
        for speaker in np.unique(speaker_test):
            ids = speaker_test == speaker
            target[ids] -= np.mean(target[ids])
            observed[ids] -= np.mean(observed[ids])
        report["headDetails"][name] = {
            **interval_by_speaker(
                y[te, i], pred[te, i], pred_time[te, i], speaker_test
            ),
            "withinSpeakerPearson": round(correlation(target, observed), 4),
        }
    for label, mask in [
        ("novelPrompt", novel),
        ("femaleMetadata", ~male),
        ("maleMetadata", male),
    ]:
        take = te & mask
        if take.any():
            report["slices"][label] = {
                "observations": int(take.sum()),
                "speakers": len(set(speaker_ids[take])),
                **{
                    name: metrics(y[take, i], pred[take, i])
                    for i, name in enumerate(TARGETS)
                },
            }
    report["inputCoverage"] = {
        "knownPronunciations": int(sum(r["phoneCoverage"] for _, r in rows)),
        "all": len(rows),
    }
    report["trainedPromptRange"] = [
        int(min(r["referenceWords"] for _, r in rows)),
        int(max(r["referenceWords"] for _, r in rows)),
    ]
    if channel_audit:
        report["microphoneTraining"] = channel_audit
    if args.verify_serving:
        report["servingParity"] = serving_check(
            args, data, splits["test"], {uid[i]: pred[i] for i in np.flatnonzero(te)}
        )
    with args.report.open("w") as stream:
        json.dump(report, stream, indent=2, allow_nan=False)
        stream.write("\n")
    print(
        json.dumps(
            {
                key: report[key]
                for key in [
                    "partitions",
                    "validationChoosesAlignment",
                    "recordingOverlap",
                    "inputCoverage",
                    "headDetails",
                ]
            },
            indent=2,
        )
    )
    print(json.dumps(report["models"]["selected"]["test"], indent=2))
    print("Weights SHA-256:", sha(path))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--cache", type=Path, default=Path(tempfile.gettempdir()) / "speechy-pron-762"
    )
    parser.add_argument("--node", default="node")
    parser.add_argument("--channel-robust", action=argparse.BooleanOptionalAction, default=True)
    parser.add_argument("--verify-serving", action="store_true")
    parser.add_argument(
        "--report", type=Path, default=ROOT / "docs/pronunciation-model-metrics.json"
    )
    parser.add_argument("--prepare-only", action="store_true")
    parser.add_argument("--output", type=Path, default=ROOT / "server")
    args = parser.parse_args()
    args.cache.mkdir(mode=0o700, parents=True, exist_ok=True)
    args.output.mkdir(parents=True, exist_ok=True)
    archive = args.cache / "source.zip"
    dictionary = args.cache / "cmudict.dict"
    download(
        f"https://codeload.github.com/jimbozhang/speechocean762/zip/{REV}",
        archive,
        SOURCE_SHA,
    )
    download(
        f"https://raw.githubusercontent.com/cmusphinx/cmudict/{CMU}/cmudict.dict",
        dictionary,
        DICT_SHA,
    )
    prepare_dictionary(dictionary, args.output / "pronunciation-cmudict.gz")
    with zipfile.ZipFile(archive) as source:
        data, splits = corpus(source)
        features_file = extract(source, data, args.cache, args.node)
    (args.cache / "split.json").write_text(json.dumps(splits))
    print("Acoustic cache", features_file, flush=True)
    if not args.prepare_only:
        train(args, data, splits, features_file)
