"""Prototipo desechable local de embeddings KNN; no es código de producción."""
import argparse
import hashlib
import json
import os
import platform
import resource
import statistics
import time
from pathlib import Path

import numpy as np
import onnxruntime as ort
from huggingface_hub import hf_hub_download
from tokenizers import Tokenizer
from safetensors.numpy import load_file

os.environ["HF_HUB_DISABLE_IMPLICIT_TOKEN"] = "1"
os.environ["HF_HUB_DISABLE_XET"] = "1"
parser = argparse.ArgumentParser()
parser.add_argument("dataset")
parser.add_argument("--cache", default="/private/tmp/aura-hu12-modelos")
parser.add_argument("--model", choices=["minilm", "e5", "distiluse"])
parser.add_argument("--offline", action="store_true")
parser.add_argument("--precision", type=float, default=0.9)
parser.add_argument("--min-coverage", type=float, default=0.0)
parser.add_argument("--solo-calibracion", action="store_true")
parser.add_argument("--score", choices=["similitud", "margen"], default="similitud")
args = parser.parse_args()
data = json.loads(Path(args.dataset).read_text(encoding="utf-8"))
models = {
    "Xenova/paraphrase-multilingual-MiniLM-L12-v2": "2c4055b12046f11709e9df2c122e59ffbdc2f900",
    "Xenova/multilingual-e5-small": "761b726dd34fb83930e26aab4e9ac3899aa1fa78",
    "Xenova/distiluse-base-multilingual-cased-v2": "cad454171d918d9873a2701ba245054b6c1760dd",
}
report = []

for model, revision in models.items():
    names = {"minilm": "Xenova/paraphrase-multilingual-MiniLM-L12-v2", "e5": "Xenova/multilingual-e5-small",
             "distiluse": "Xenova/distiluse-base-multilingual-cased-v2"}
    if args.model and names[args.model] != model:
        continue
    files = {name: hf_hub_download(model, name, revision=revision, cache_dir=args.cache, token=False, local_files_only=args.offline)
             for name in ["onnx/model_quantized.onnx", "tokenizer.json"]}
    dense = None
    if args.model == "distiluse" or "distiluse" in model:
        files["2_Dense/model.safetensors"] = hf_hub_download(
            "sentence-transformers/distiluse-base-multilingual-cased-v2", "2_Dense/model.safetensors",
            revision="bfe45d0732ca50787611c0fe107ba278c7f3f889", cache_dir=args.cache, token=False, local_files_only=args.offline)
    start = time.perf_counter()
    session = ort.InferenceSession(files["onnx/model_quantized.onnx"], providers=["CPUExecutionProvider"])
    tokenizer = Tokenizer.from_file(files["tokenizer.json"])
    if "distiluse" in model:
        dense = load_file(files["2_Dense/model.safetensors"])
    tokenizer.enable_truncation(max_length=128)
    load_ms = (time.perf_counter() - start) * 1000
    prefix = "query: " if "e5" in model else ""

    def encode(text):
        item = tokenizer.encode(prefix + text)
        values = {"input_ids": np.array([item.ids], dtype=np.int64),
                  "attention_mask": np.array([item.attention_mask], dtype=np.int64),
                  "token_type_ids": np.array([item.type_ids], dtype=np.int64)}
        inputs = {entry.name: values[entry.name] for entry in session.get_inputs()}
        output = session.run(None, inputs)[0]
        mask = values["attention_mask"][..., None]
        vector = (output * mask).sum(axis=1) / mask.sum(axis=1)
        if dense is not None:
            vector = np.tanh(vector @ dense["linear.weight"].T + dense["linear.bias"])
        return vector[0] / np.linalg.norm(vector[0])

    start = time.perf_counter()
    encode("Calentamiento sintético")
    first_ms = (time.perf_counter() - start) * 1000
    refs = np.stack([encode(text) for _, text in data["referencia"]])
    labels = [label for label, _ in data["referencia"]]
    def predict(rows):
        result = []
        times = []
        for expected, text in rows:
            start = time.perf_counter()
            vector = encode(text)
            scores = refs @ vector
            idx = int(np.argmax(scores))
            other = max(float(score) for score, label in zip(scores, labels) if label != labels[idx])
            confidence = float(scores[idx]) if args.score == "similitud" else float(scores[idx]) - other
            times.append((time.perf_counter() - start) * 1000)
            result.append({"expected": expected, "nearest": labels[idx], "similarity": float(scores[idx]), "score": confidence})
        return result, times
    calibration, _ = predict(data["calibracion"])
    thresholds = sorted({row["score"] for row in calibration})
    frontier = []
    choices = []
    for threshold in thresholds:
        selected = [row for row in calibration if row["score"] >= threshold]
        correct = sum(row["nearest"] == row["expected"] for row in selected)
        labelled = sum(row["expected"] != "abstencion" for row in calibration)
        labelled_selected = sum(row["expected"] != "abstencion" for row in selected)
        frontier.append({"umbral": threshold, "decisiones": len(selected), "correctas": correct,
                         "precision": correct / len(selected), "cobertura_conocidas": labelled_selected / labelled})
        if len(selected) >= 4 and correct / len(selected) >= args.precision and labelled_selected / labelled >= args.min_coverage:
            choices.append((len(selected), -threshold, threshold))
    threshold = max(choices)[2] if choices else None
    if args.solo_calibracion:
        report.append({"model": model, "revision": revision, "calibration": calibration, "frontier": frontier})
        continue
    evaluation, latencies = predict(data["evaluacion"])
    for row in evaluation:
        row["actual"] = row["nearest"] if threshold is not None and row["score"] >= threshold else "abstencion"
    decided = [row for row in evaluation if row["actual"] != "abstencion"]
    sizes = {name: Path(path).stat().st_size for name, path in files.items()}
    hashes = {name: hashlib.file_digest(open(path, "rb"), "sha256").hexdigest() for name, path in files.items()}
    report.append({"model": model, "revision": revision, "files_bytes": sizes, "sha256": hashes,
                   "load_ms": load_ms, "first_ms": first_ms, "warm_median_ms": statistics.median(latencies),
                   "warm_p95_ms": sorted(latencies)[int(np.ceil(len(latencies) * .95)) - 1],
                   "threshold": threshold, "calibration": calibration, "evaluation": evaluation,
                   "decisions": len(decided), "correct_decisions": sum(r["actual"] == r["expected"] for r in decided),
                   "correct_total": sum(r["actual"] == r["expected"] for r in evaluation),
                   "process_peak_rss_bytes": resource.getrusage(resource.RUSAGE_SELF).ru_maxrss})
print(json.dumps({"platform": platform.platform(), "python": platform.python_version(), "score": args.score, "precision_objetivo": args.precision,
                  "cobertura_minima": args.min_coverage,
                  "onnxruntime": ort.__version__, "numpy": np.__version__, "models": report}, ensure_ascii=False, indent=2))
