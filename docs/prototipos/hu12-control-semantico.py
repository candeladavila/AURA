"""Control de dominio exploratorio; las salidas no contienen textos."""
import argparse
import json
from pathlib import Path
import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

p = argparse.ArgumentParser()
p.add_argument('dataset')
p.add_argument('model')
p.add_argument('tokenizer')
p.add_argument('--fixed-threshold', type=float, default=None)
a = p.parse_args()
data = json.loads(Path(a.dataset).read_text())
session = ort.InferenceSession(a.model, providers=['CPUExecutionProvider'])
tokenizer = Tokenizer.from_file(a.tokenizer)
tokenizer.enable_truncation(max_length=128)
def encode(text):
    tok = tokenizer.encode(text)
    values = {'input_ids': np.array([tok.ids], dtype=np.int64), 'attention_mask': np.array([tok.attention_mask], dtype=np.int64), 'token_type_ids': np.array([tok.type_ids], dtype=np.int64)}
    output = session.run(None, {entry.name: values[entry.name] for entry in session.get_inputs()})[0]
    mask = values['attention_mask'][..., None]
    vector = ((output * mask).sum(axis=1) / mask.sum(axis=1))[0]
    return vector / np.linalg.norm(vector)
refs = data['references']
ref_vectors = np.stack([encode(text) for _, text in refs])
labels = [label for label, _ in refs]
neg_vectors = np.stack([encode(row['text']) for row in data['negative']])
def predict(items):
    result = []
    for row in items:
        vector = encode(row['text'])
        scores = ref_vectors @ vector
        idx = int(np.argmax(scores))
        best = float(scores[idx])
        other = max(float(score) for score, label in zip(scores, labels) if label != labels[idx])
        separation = best - float(np.max(neg_vectors @ vector))
        embedding = labels[idx] if best >= .6765026169656927 and best-other >= .24152580220061282 else 'abstencion'
        result.append({k: row[k] for k in ('id', 'expected', 'rule', 'lang', 'intent') if k in row} | {'separation': separation, 'embedding': embedding})
    return result
calibration = predict(data['calibration'])
def decide(row, threshold):
    return row['rule'] if threshold is not None and row['rule'] != 'abstencion' and row['separation'] >= threshold else row['embedding']
known = sum(row['expected'] != 'abstencion' for row in calibration)
choices = []
for threshold in {row['separation'] for row in calibration}:
    selected = [(row, decide(row, threshold)) for row in calibration]
    selected = [(row, actual) for row, actual in selected if actual != 'abstencion']
    if len(selected) < 4:
        continue
    correct = sum(row['expected'] == actual for row, actual in selected)
    coverage = sum(row['expected'] != 'abstencion' for row, actual in selected) / known
    if correct / len(selected) >= .95 and coverage >= .20:
        choices.append((len(selected), threshold))
threshold = a.fixed_threshold if a.fixed_threshold is not None else (max(choices)[1] if choices else None)
for row in calibration:
    row['actual'] = decide(row, threshold)
evaluation = predict(data['evaluation'])
general = predict(data['general'])
examples = predict(data['examples'])
for rows in (evaluation, general, examples):
    for row in rows:
        row['actual'] = decide(row, threshold)
print(json.dumps({'negative_reference_ids': [row['id'] for row in data['negative']], 'threshold': threshold,
                  'calibration': calibration, 'evaluation': evaluation, 'general': general, 'examples': examples}, indent=2))
