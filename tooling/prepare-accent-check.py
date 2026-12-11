"""Prepare the fixed adult VCTK 0.92 evaluation slice outside the repository.

Requires requests, numpy, scipy and soundfile. Only mathematical aggregates are
published. The local manifest contains references for independent recognition.
"""
import argparse
import hashlib
import io
import json
import os
from pathlib import Path
import tempfile
import time
import zipfile

import requests
import soundfile as sf
from scipy.signal import resample_poly
from math import gcd


URL = 'https://datashare.ed.ac.uk/server/api/core/bitstreams/535f4286-e54c-4038-838c-a02285e32cb2/content'
LENGTH = 11747302977
GROUPS = ('American', 'Indian', 'Scottish', 'SouthAfrican')
PROMPTS = ((7, 9), (10, 11), (12, 14))
SEED = b'speechy-vctk-adult-paired-v1'


class ArchiveRanges(io.RawIOBase):
    """Fetch only the zip directory and requested members of the 11 GB archive."""

    def __init__(self, path):
        self.path = path
        self.path.mkdir(exist_ok=True, mode=0o700)
        self.pos = 0
        self.http = requests.Session()

    def seekable(self):
        return True

    def tell(self):
        return self.pos

    def seek(self, offset, whence=0):
        self.pos = offset + (self.pos if whence == 1 else LENGTH if whence == 2 else 0)
        if self.pos < 0:
            raise OSError('negative offset')
        return self.pos

    def read(self, size=-1):
        start = self.pos
        if start >= LENGTH or size == 0:
            return b''
        end = LENGTH if size < 0 else min(start + size, LENGTH)
        # A local zip header, filename and payload are usually read separately.
        block = 131072
        left, right = start // block * block, min(((end + block - 1) // block) * block, LENGTH)
        path = self.path / f'{left}-{right}'
        if not path.exists():
            request_range = f'{left}-{right - 1}'
            for retry in range(3):
                try:
                    response = self.http.get(URL, params={'segment': request_range},
                                             headers={'Range': 'bytes=' + request_range}, timeout=60)
                    response.raise_for_status()
                    data = response.content
                    if response.headers.get('Content-Range') != f'bytes {request_range}/{LENGTH}' or len(data) != right - left:
                        raise RuntimeError('The archive no longer matches the pinned range layout.')
                    path.write_bytes(data)
                    break
                except requests.RequestException:
                    if retry == 2:
                        raise
                    time.sleep(retry + 1)
        with path.open('rb') as f:
            f.seek(start - left)
            data = f.read(end - start)
        self.pos = end
        return data


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('cache', type=Path)
    parser.add_argument('--microphone-pairs', action='store_true',
                        help='Create a separate private, paired microphone manifest for the acoustic check')
    parser.add_argument('--holdout-microphone-pairs', action='store_true',
                        help='Use a different sentence and speakers held out from the first microphone comparison')
    args = parser.parse_args()
    cache = args.cache.resolve()
    cache.mkdir(parents=True, exist_ok=True, mode=0o700)
    cache.chmod(0o700)
    rows = []
    paired = args.microphone_pairs or args.holdout_microphone_pairs
    pair_prompt = 13 if args.holdout_microphone_pairs else 10
    groups = ('American', 'Scottish', 'English', 'Canadian') if args.holdout_microphone_pairs else GROUPS
    with zipfile.ZipFile(ArchiveRanges(cache / 'ranges')) as archive:
        members = set(archive.namelist())
        people = {group: [] for group in groups}
        for line in archive.read('speaker-info.txt').decode().splitlines()[1:]:
            p = line.split()
            if len(p) >= 4 and p[1].isdigit() and int(p[1]) >= 18 and p[3] in people:
                speaker = 'p' + p[0].removeprefix('p')
                required = [f'wav48_silence_trimmed/{speaker}/{speaker}_{n:03}_mic1.flac'
                            for pair in PROMPTS for n in pair]
                if all(f in members for f in required):
                    people[p[3]].append(speaker)
        shared_texts = {}
        for group, speakers in people.items():
            speakers.sort(key=lambda code: hashlib.sha256(SEED + code.encode()).digest())
            if len(speakers) < len(PROMPTS):
                raise ValueError(f'Insufficient eligible speakers for {group}')
            eligible = speakers
            if paired:
                used = set()
                if args.holdout_microphone_pairs and group in GROUPS:
                    prior = [s for s in speakers if f'wav48_silence_trimmed/{s}/{s}_010_mic2.flac' in members]
                    used.update(speakers[:len(PROMPTS)])
                    used.update(prior[:len(PROMPTS)])
                eligible = [s for s in speakers if s not in used
                            and all(f'wav48_silence_trimmed/{s}/{s}_{pair_prompt:03}_mic{m}.flac' in members for m in (1, 2))]
                if len(eligible) < len(PROMPTS):
                    raise ValueError(f'Insufficient paired microphones for {group}')
            for speaker, prompts in zip(eligible, PROMPTS):
                if paired:
                    prompts = (pair_prompt,)
                for num in prompts:
                    stem = f'{speaker}_{num:03}'
                    reference = archive.read(f'txt/{speaker}/{stem}.txt').decode().strip()
                    if reference != shared_texts.setdefault(num, reference):
                        raise ValueError('The parallel target sentences differ.')
                    result = dict(group=group, prompt=num)
                    for mic in ((1, 2) if paired else (1,)):
                        sound = archive.read(f'wav48_silence_trimmed/{speaker}/{stem}_mic{mic}.flac')
                        audio, sample_rate = sf.read(io.BytesIO(sound), dtype='float32')
                        if audio.ndim != 1:
                            raise ValueError('Expected a single microphone channel.')
                        divisor = gcd(sample_rate, 16000)
                        samples = resample_poly(audio, 16000 // divisor, sample_rate // divisor)
                        out = io.BytesIO()
                        sf.write(out, samples, 16000, format='WAV', subtype='PCM_16')
                        wav = out.getvalue()
                        digest = hashlib.sha256(wav).hexdigest()
                        (cache / (digest + '.wav')).write_bytes(wav)
                        if paired:
                            result['mic' + str(mic)] = digest + '.wav'
                        else:
                            result['hash'] = digest
                        result['reference'] = reference
                        if not paired:
                            result['seconds'] = round(len(samples) / 16000, 3)
                    rows.append(result)
    fd, temp = tempfile.mkstemp(dir=cache)
    with os.fdopen(fd, 'w') as f:
        json.dump(rows, f, ensure_ascii=False)
    target = cache / ('holdout-mics.json' if args.holdout_microphone_pairs else 'paired-mics.json' if paired else 'manifest.json')
    os.replace(temp, target)
    print(f'{len(rows)} rows from {len(groups) * len(PROMPTS)} adult speakers; {len(shared_texts)} matched prompts.')
    print('Manifest SHA-256:', hashlib.sha256(target.read_bytes()).hexdigest())


if __name__ == '__main__':
    main()
