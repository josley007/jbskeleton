"""Internal CPU embedding endpoint. Weights and tokenizer are pinned in the image."""
import json
from http.server import BaseHTTPRequestHandler, HTTPServer

import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

MODEL = "bge-small-zh-v1.5"
options = ort.SessionOptions()
options.intra_op_num_threads = 2
session = ort.InferenceSession("model.onnx", options, providers=["CPUExecutionProvider"])
tokenizer = Tokenizer.from_file("tokenizer.json")
tokenizer.enable_padding(pad_id=0, pad_token="[PAD]")
tokenizer.enable_truncation(max_length=512)


class Handler(BaseHTTPRequestHandler):
    def respond(self, status, value):
        payload = json.dumps(value, separators=(",", ":")).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def do_POST(self):
        if self.path != "/v1/embeddings":
            return self.respond(404, {"error": "Unknown route"})
        try:
            size = int(self.headers.get("Content-Length", 0))
            if not 0 < size <= 256000:
                return self.respond(413, {"error": "Invalid batch size"})
            req = json.loads(self.rfile.read(size))
            texts = req["input"]
            if req["model"] != MODEL or not isinstance(texts, list) or not 1 <= len(texts) <= 32:
                raise ValueError("Invalid model or input")
            if not all(isinstance(text, str) and 0 < len(text) <= 12000 for text in texts):
                raise ValueError("Invalid text")
        except (KeyError, TypeError, ValueError):
            return self.respond(400, {"error": "Invalid embedding request"})
        try:
            rows = tokenizer.encode_batch(texts)
            values = {"input_ids": "ids", "attention_mask": "attention_mask", "token_type_ids": "type_ids"}
            inputs = {arg.name: np.asarray([getattr(row, values[arg.name]) for row in rows], dtype=np.int64)
                      for arg in session.get_inputs()}
            vectors = session.run(None, inputs)[0][:, 0, :]
            vectors /= np.maximum(np.linalg.norm(vectors, axis=1, keepdims=True), 1e-12)
            self.respond(200, {"model": MODEL, "data": [
                {"index": index, "embedding": vector.tolist()} for index, vector in enumerate(vectors)
            ]})
        except (RuntimeError, ValueError):
            self.respond(500, {"error": "Inference failed"})


if __name__ == "__main__":
    HTTPServer(("0.0.0.0", 8080), Handler).serve_forever()
