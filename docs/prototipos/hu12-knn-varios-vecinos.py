"""KNN exploratorio con referencias externas; no es código de producción."""
import argparse
import collections
import hashlib
import json
from pathlib import Path
import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

p = argparse.ArgumentParser()
for arg in ('corpus', 'train', 'test', 'general', 'model', 'tokenizer'):
    p.add_argument(arg)
a = p.parse_args()
corpus = json.loads(Path(a.corpus).read_text())
train_bytes = Path(a.train).read_bytes()
test_bytes = Path(a.test).read_bytes()
train_external = [json.loads(line) for line in train_bytes.decode().splitlines()]
test_external = [json.loads(line) for line in test_bytes.decode().splitlines()]
mapping = {'bugfix': 'depuracion', 'add_feature': 'implementacion', 'write_tests': 'pruebas', 'question': 'explicacion'}
calibration = [{'id': f'C{i+1}', 'expected': label, 'text': text} for i, (label, text) in enumerate(corpus['calibracion'])]
test = [{'id': row['id'], 'expected': mapping[row['intent']], 'text': row['task']} for row in test_external if row['intent'] in mapping]
used = {row['text'] for row in calibration + test}
refs = [(label, text) for label, text in corpus['referencia'] if text not in used]
refs += [(mapping[row['intent']], row['task']) for row in train_external if row['intent'] in mapping and row['task'] not in used]
general = json.loads(Path(a.general).read_text())
for row in general: row['expected'] = 'abstencion'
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
def score(rows, k):
    result = []
    for row in rows:
        scores = vectors @ encode(row['text'])
        indices = np.argsort(-scores, kind='stable')[:k]
        votes = collections.Counter(labels[int(index)] for index in indices)
        ordered = sorted(votes.items(), key=lambda item: (-item[1], item[0]))
        top = ordered[0][1]
        second = ordered[1][1] if len(ordered) > 1 else 0
        nearest = ordered[0][0] if top > second else None
        item = {key: row[key] for key in ('id', 'expected', 'lang', 'intent') if key in row}
        item.update(nearest=nearest, similarity=float(scores[int(indices[0])]), margin=(top-second)/k)
        result.append(item)
    return result

def evaluate(k):
    cal = score(calibration, k)
    known = sum(row['expected'] != 'abstencion' for row in cal)
    choices = []
    for similarity in {row['similarity'] for row in cal}:
        for margin in {row['margin'] for row in cal}:
            selected = [row for row in cal if row['nearest'] is not None and row['similarity'] >= similarity and row['margin'] >= margin]
            if len(selected) < 4: continue
            correct = sum(row['nearest'] == row['expected'] for row in selected)
            coverage = sum(row['expected'] != 'abstencion' for row in selected) / known
            if correct / len(selected) >= .95 and coverage >= .20:
                choices.append((len(selected), similarity, margin))
    choice = max(choices) if choices else None
    def apply(rows):
        for row in rows:
            row['actual'] = row['nearest'] if choice and row['nearest'] is not None and row['similarity'] >= choice[1] and row['margin'] >= choice[2] else 'abstencion'
        return rows
    return {'k': k, 'thresholds': {'similarity': choice[1], 'margin': choice[2]} if choice else None,
            'calibration': apply(cal), 'evaluation': apply(score(test, k)), 'general': apply(score(general, k))}

out = {'train_sha256': hashlib.sha256(train_bytes).hexdigest(), 'test_sha256': hashlib.sha256(test_bytes).hexdigest(),
       'references': len(refs), 'references_by_label': dict(collections.Counter(label for label, _ in refs)),
       'excluded_reference_duplicates': sum(text in used for _, text in corpus['referencia']),
       'excluded_train_duplicates': sum(row['task'] in used for row in train_external if row['intent'] in mapping),
       'models': [evaluate(k) for k in (3, 5, 7)]}
print(json.dumps(out, indent=2))
