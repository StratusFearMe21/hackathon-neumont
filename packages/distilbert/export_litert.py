# /// script
# requires-python = ">=3.11"
# dependencies = [
#     "huggingface-hub==0.36.2",
#     "jax==0.8.2",  # Keep GELU lowering compatible with LiteRT Torch's StableHLO version.
#     "litert-torch==0.10.0",
#     "numpy",
#     "torch==2.11.0",
#     "transformers==4.57.6",
# ]
#
# [[tool.uv.index]]
# name = "pytorch-cpu"
# url = "https://download.pytorch.org/whl/cpu"
# explicit = true
#
# [tool.uv.sources]
# torch = { index = "pytorch-cpu", marker = "sys_platform == 'linux'" }
# ///
"""Export the Inspec keyphrase classifier as a LiteRT.js model.

Run with `uv run --python 3.12 export_litert.py`.
Tokenize with the exported WordPiece tokenizer and pad or truncate to the
chosen sequence length. Pass `input_ids` and `attention_mask` as int32 tensors
with shape [1, sequence_length]. The float32 `logits` output has shape
[1, sequence_length, 3]. Look up class IDs in config.json's `id2label` map.
"""

import argparse
from pathlib import Path
from tempfile import TemporaryDirectory

MODEL_ID = "ml6team/keyphrase-extraction-distilbert-inspec"
MODEL_FILENAME = "keyphrase-extraction-distilbert-inspec.tflite"


def main() -> None:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=Path("litert-model"),
        help="destination for the model, tokenizer and config (default: %(default)s)",
    )
    parser.add_argument(
        "--sequence-length",
        type=int,
        default=256,
        help="fixed token count, including special tokens (2–512, default: %(default)s)",
    )
    args = parser.parse_args()
    if not 2 <= args.sequence_length <= 512:
        parser.error("--sequence-length must be between 2 and 512")

    import litert_torch
    import numpy as np
    import torch
    from huggingface_hub import snapshot_download
    from transformers import AutoModelForTokenClassification, AutoTokenizer

    class TokenClassifier(torch.nn.Module):
        def __init__(self, classifier):
            super().__init__()
            self.classifier = classifier

        def forward(self, input_ids, attention_mask):
            logits = self.classifier(input_ids=input_ids, attention_mask=attention_mask).logits
            return {"logits": logits}

    snapshot = snapshot_download(
        MODEL_ID,
        allow_patterns=[
            "config.json",
            "pytorch_model.bin",
            "special_tokens_map.json",
            "tokenizer.json",
            "tokenizer_config.json",
            "vocab.txt",
        ],
    )
    tokenizer = AutoTokenizer.from_pretrained(snapshot, local_files_only=True)
    tokenizer.model_max_length = args.sequence_length
    classifier = AutoModelForTokenClassification.from_pretrained(
        snapshot, local_files_only=True, attn_implementation="eager"
    )
    model = TokenClassifier(classifier).eval()

    encoded = tokenizer(
        "Neural networks learn representations for scientific keyphrase extraction.",
        padding="max_length",
        truncation=True,
        max_length=args.sequence_length,
        return_tensors="pt",
    )
    inputs = {name: encoded[name].to(torch.int32) for name in ("input_ids", "attention_mask")}
    print(f"Converting {MODEL_ID} for {args.sequence_length} tokens.", flush=True)
    with torch.no_grad():
        expected = model(**inputs)["logits"].numpy()
        converted = litert_torch.convert(model, sample_kwargs=inputs)

    args.output_dir.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=args.output_dir) as staging_dir:
        staging = Path(staging_dir)
        model_path = staging / MODEL_FILENAME
        converted.export(str(model_path))

        exported = litert_torch.load(str(model_path))
        actual = exported(**{name: value.numpy() for name, value in inputs.items()})["logits"]
        np.testing.assert_allclose(actual, expected, rtol=1e-3, atol=1e-3)

        tokenizer.save_pretrained(staging)
        classifier.config.save_pretrained(staging)
        for artifact in staging.iterdir():
            artifact.replace(args.output_dir / artifact.name)

    print(f"Exported and verified {args.output_dir / MODEL_FILENAME}")


if __name__ == "__main__":
    main()
