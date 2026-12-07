"""Prepara referencias MASSIVE temporales; no incluye textos en el informe."""
import argparse
import hashlib
import json
import random
import tarfile
from pathlib import Path

p = argparse.ArgumentParser()
for arg in ('massive', 'base', 'external', 'output', 'metadata'): p.add_argument(arg)
p.add_argument('--add-observed-adversarial', action='store_true')
a = p.parse_args()
base = json.loads(Path(a.base).read_text())
external = json.loads(Path(a.external).read_text())
archive_bytes = Path(a.massive).read_bytes()
intents = ['weather_query', 'alarm_set', 'music_query', 'datetime_query',
           'calendar_set', 'calendar_query', 'play_music', 'cooking_recipe']
with tarfile.open(a.massive, 'r:gz') as archive:
    languages = {}
    for lang in ('es-ES', 'en-US'):
        languages[lang] = {r['id']: r for r in map(json.loads, archive.extractfile(f'1.1/data/{lang}.jsonl')) if r['partition'] == 'train'}
    rng = random.Random(44)
    selected = {}
    for intent in intents:
        pool = sorted(identifier for identifier, row in languages['es-ES'].items()
                      if row['intent'] == intent and identifier in languages['en-US']
                      and languages['en-US'][identifier]['intent'] == intent)
        selected[intent] = rng.sample(pool, 5)
negative = []
for lang, items in languages.items():
    for intent, ids in selected.items():
        for identifier in ids:
            negative.append({'id': identifier, 'lang': lang, 'intent': intent, 'expected': 'abstencion', 'text': items[identifier]['utt']})
test_ids = {row['id'] for row in base['general']}
assert not test_ids.intersection(identifier for values in selected.values() for identifier in values)
assert len(negative) == 80
base['negative'].extend(negative)
base['evaluation'] = external['evaluation']
if a.add_observed_adversarial:
    base['negative'].extend(base['examples'])
    base['examples'] = []
Path(a.output).write_text(json.dumps(base))
Path(a.metadata).write_text(json.dumps({'sha256_massive': hashlib.sha256(archive_bytes).hexdigest(),
                                        'semilla': 44, 'ids_por_intencion': selected,
                                        'adversarios_observados_en_referencias': a.add_observed_adversarial}, indent=2))
