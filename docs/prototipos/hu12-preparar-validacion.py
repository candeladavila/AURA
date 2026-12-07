"""Selecciona la validación externa fijada; los textos quedan en la carpeta temporal."""
import argparse
import hashlib
import json
import random
import tarfile
from pathlib import Path

p = argparse.ArgumentParser()
for arg in ('mimo', 'massive', 'base', 'output', 'metadata'): p.add_argument(arg)
a = p.parse_args()
base = json.loads(Path(a.base).read_text())
mimo_bytes = Path(a.mimo).read_bytes()
rows = [json.loads(line) for line in mimo_bytes.decode().splitlines()]
mapping = {'debugging': 'depuracion', 'code_generation': 'implementacion',
           'test_generation': 'pruebas', 'code_explanation': 'explicacion'}
used = {text for _, text in base['references']} | {row['text'] for row in base['negative'] + base['calibration']}
rng = random.Random(45)
evaluation = []
excluded = []
selected = {}
for task, label in mapping.items():
    pool = sorted((row for row in rows if row['task_type'] == task), key=lambda row: row['id'])
    chosen = rng.sample(pool, 25)
    selected[task] = [row['id'] for row in chosen]
    for row in chosen:
        if row['instruction'] in used:
            excluded.append(row['id'])
        else:
            evaluation.append({'id': row['id'], 'expected': label, 'text': row['instruction']})

intents = ['lists_createoradd', 'iot_cleaning', 'alarm_query', 'email_sendemail']
with tarfile.open(a.massive, 'r:gz') as archive:
    languages = {}
    for lang in ('es-ES', 'en-US'):
        languages[lang] = {r['id']: r for r in map(json.loads, archive.extractfile(f'1.1/data/{lang}.jsonl')) if r['partition'] == 'test'}
    rng_general = random.Random(45)
    chosen_general = {}
    for intent in intents:
        pool = sorted(identifier for identifier, row in languages['es-ES'].items()
                      if row['intent'] == intent and identifier in languages['en-US']
                      and languages['en-US'][identifier]['intent'] == intent)
        chosen_general[intent] = rng_general.sample(pool, 25)
    negative_text = {row['text'] for row in base['negative']}
    negative_ids = {row['id'] for row in base['negative']}
    general = []
    excluded_general = []
    for intent, ids in chosen_general.items():
        for identifier in ids:
            if identifier in negative_ids or any(languages[lang][identifier]['utt'] in negative_text for lang in languages):
                excluded_general.append(identifier)
                continue
            for lang in languages:
                general.append({'id': identifier, 'lang': lang, 'intent': intent, 'expected': 'abstencion', 'text': languages[lang][identifier]['utt']})
base['evaluation'] = evaluation
base['general'] = general
base['examples'] = []
Path(a.output).write_text(json.dumps(base))
metadata = {'sha256_mimo': hashlib.sha256(mimo_bytes).hexdigest(),
            'sha256_massive': hashlib.sha256(Path(a.massive).read_bytes()).hexdigest(),
            'semilla': 45, 'mimo_ids_por_categoria': selected, 'mimo_duplicados_excluidos': excluded,
            'massive_ids_por_intencion': chosen_general, 'massive_duplicados_excluidos': excluded_general,
            'total_mimo': len(evaluation), 'total_massive': len(general)}
Path(a.metadata).write_text(json.dumps(metadata, indent=2))
