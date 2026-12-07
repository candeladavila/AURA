"""Selecciona ejemplos generales de calibración sin copiar textos al repositorio."""
import argparse
import json
import random
import tarfile
from pathlib import Path

p = argparse.ArgumentParser()
for arg in ('massive', 'base', 'output', 'metadata'): p.add_argument(arg)
a = p.parse_args()
base = json.loads(Path(a.base).read_text())
intents = ['weather_query', 'alarm_set', 'music_query', 'datetime_query',
           'calendar_set', 'calendar_query', 'play_music', 'cooking_recipe']
excluded_ids = {row['id'] for row in base['negative']}
excluded_text = {row['text'] for row in base['negative']}
with tarfile.open(a.massive, 'r:gz') as archive:
    languages = {}
    for lang in ('es-ES', 'en-US'):
        languages[lang] = {r['id']: r for r in map(json.loads, archive.extractfile(f'1.1/data/{lang}.jsonl')) if r['partition'] == 'train'}
    rng = random.Random(46)
    selected = {}
    for intent in intents:
        pool = sorted(identifier for identifier, row in languages['es-ES'].items()
                      if identifier not in excluded_ids and row['intent'] == intent
                      and identifier in languages['en-US'] and languages['en-US'][identifier]['intent'] == intent
                      and all(languages[lang][identifier]['utt'] not in excluded_text for lang in languages))
        selected[intent] = rng.sample(pool, 5)
    result = []
    for lang, items in languages.items():
        for intent, ids in selected.items():
            for identifier in ids:
                result.append({'id': identifier, 'lang': lang, 'intent': intent, 'expected': 'abstencion', 'text': items[identifier]['utt']})
assert len(result) == 80
base['domain_calibration'] = result
Path(a.output).write_text(json.dumps(base))
Path(a.metadata).write_text(json.dumps({'semilla': 46, 'ids_por_intencion': selected}, indent=2))
