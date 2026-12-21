"""Offline CPU inference for the pinned MiniLM tokenizer and ONNX model."""

import json
from pathlib import Path
import sys

import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer


def main():
    directory = Path(sys.argv[1])
    texts = json.load(sys.stdin)
    tokenizer = Tokenizer.from_file(str(directory / "tokenizer.json"))
    tokenizer.enable_truncation(max_length=256)
    tokenizer.enable_padding()
    encoded = tokenizer.encode_batch(texts)
    features = {
        "input_ids": np.array([item.ids for item in encoded], dtype=np.int64),
        "attention_mask": np.array([item.attention_mask for item in encoded], dtype=np.int64),
        "token_type_ids": np.array([item.type_ids for item in encoded], dtype=np.int64),
    }
    options = ort.SessionOptions()
    options.intra_op_num_threads = 1
    options.inter_op_num_threads = 1
    model = ort.InferenceSession(str(directory / "onnx/model_quantized.onnx"),
                                 sess_options=options, providers=["CPUExecutionProvider"])
    hidden = model.run(None, {item.name: features[item.name] for item in model.get_inputs()})[0]
    mask = features["attention_mask"][..., None]
    pooled = (hidden * mask).sum(axis=1) / mask.sum(axis=1)
    norms = np.linalg.norm(pooled, axis=1, keepdims=True)
    if np.any(norms == 0):
        raise ValueError("Empty model embedding")
    json.dump((pooled / norms).tolist(), sys.stdout, allow_nan=False)


if __name__ == "__main__":
    main()
