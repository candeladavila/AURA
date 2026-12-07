"""KNN con control semántico local; experimento, no código de producción."""
import argparse
import collections
import hashlib
import json
import random
from pathlib import Path
import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

p = argparse.ArgumentParser()
for arg in ('dataset', 'train', 'observed', 'model', 'tokenizer'): p.add_argument(arg)
a = p.parse_args()
data = json.loads(Path(a.dataset).read_text())
observed = json.loads(Path(a.observed).read_text())
train_bytes = Path(a.train).read_bytes()
train = [json.loads(line) for line in train_bytes.decode().splitlines()]
mapping = {'bugfix': 'depuracion', 'add_feature': 'implementacion', 'write_tests': 'pruebas', 'question': 'explicacion'}
calibration = data['calibration'] + data['domain_calibration']
existing = {row['text'] for row in calibration + data['evaluation'] + observed['evaluation']}
rng = random.Random(47)
external_calibration = []
for intent in ('bugfix', 'add_feature', 'write_tests', 'question'):
    pool = sorted((row for row in train if row['intent'] == intent and row['task'] not in existing), key=lambda row: row['id'])
    external_calibration.extend({'id': row['id'], 'expected': mapping[intent], 'text': row['task']} for row in rng.sample(pool, 15))
calibration.extend(external_calibration)
used = {row['text'] for row in calibration + data['evaluation'] + observed['evaluation']}
refs = [(label, text) for label, text in data['references'] if text not in used]
refs += [(mapping[row['intent']], row['task']) for row in train if row['intent'] in mapping and row['task'] not in used]
negatives = data['negative']
session = ort.InferenceSession(a.model, providers=['CPUExecutionProvider'])
tokenizer = Tokenizer.from_file(a.tokenizer)
tokenizer.enable_truncation(max_length=128)
def encode(text):
    tok = tokenizer.encode(text)
    values = {'input_ids': np.array([tok.ids], dtype=np.int64), 'attention_mask': np.array([tok.attention_mask], dtype=np.int64), 'token_type_ids': np.array([tok.type_ids], dtype=np.int64)}
    output = session.run(None, {entry.name: values[entry.name] for entry in session.get_inputs()})[0]
    mask = values['attention_mask'][..., None]
    vec = ((output * mask).sum(axis=1) / mask.sum(axis=1))[0]
    return vec / np.linalg.norm(vec)
vectors = np.stack([encode(text) for _, text in refs])
labels = [label for label, _ in refs]
neg_vectors = np.stack([encode(row['text']) for row in negatives])
def score(rows):
    result = []
    for row in rows:
        vector = encode(row['text'])
        scores = vectors @ vector
        idx = int(np.argmax(scores))
        best = float(scores[idx])
        other = max(float(value) for value, label in zip(scores, labels) if label != labels[idx])
        domain = best - float(np.max(neg_vectors @ vector))
        item = {key: row[key] for key in ('id', 'expected', 'lang', 'intent') if key in row}
        item.update(nearest=labels[idx], domain=domain, margin=best-other)
        result.append(item)
    return result
cal = score(calibration)
known = sum(row['expected'] != 'abstencion' for row in cal)
choices = []
for domain in {row['domain'] for row in cal}:
    for margin in {row['margin'] for row in cal}:
        selected = [row for row in cal if row['domain'] >= domain and row['margin'] >= margin]
        if len(selected) < 4: continue
        correct = sum(row['nearest'] == row['expected'] for row in selected)
        coverage = sum(row['expected'] != 'abstencion' for row in selected) / known
        if correct / len(selected) >= .95 and coverage >= .20:
            choices.append((len(selected), domain, margin))
choice = max(choices) if choices else None
def apply(rows):
    for row in rows:
        row['actual'] = row['nearest'] if choice and row['domain'] >= choice[1] and row['margin'] >= choice[2] else 'abstencion'
    return rows
out = {'train_sha256': hashlib.sha256(train_bytes).hexdigest(), 'references': len(refs),
       'external_calibration_ids': [row['id'] for row in external_calibration],
       'references_by_label': dict(collections.Counter(label for label, _ in refs)),
       'negative_references': len(negatives), 'thresholds': {'domain': choice[1], 'margin': choice[2]} if choice else None,
       'calibration': apply(cal), 'external': apply(score(data['evaluation'])),
       'mimo_observed': apply(score(observed['evaluation'])),
       'general_observed': apply(score(data['general'])), 'general_mimo_observed': apply(score(observed['general']))}
print(json.dumps(out, indent=2))
