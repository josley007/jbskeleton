FROM python:3.11-slim
WORKDIR /srv
RUN pip install --no-cache-dir onnxruntime==1.22.1 tokenizers==0.21.4 numpy==2.2.6
ARG MODEL_REVISION=75c43b069aac4d136ba6bc1122f995fedcfd2781
ADD https://huggingface.co/Xenova/bge-small-zh-v1.5/resolve/${MODEL_REVISION}/tokenizer.json tokenizer.json
ADD https://huggingface.co/Xenova/bge-small-zh-v1.5/resolve/${MODEL_REVISION}/onnx/model_int8.onnx model.onnx
COPY server.py .
EXPOSE 8080
CMD ["python", "-u", "server.py"]
