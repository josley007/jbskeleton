FROM python:3.11-slim
RUN pip install --no-cache-dir python-pptx==1.0.2 reportlab==4.4.3 Pillow==11.3.0 pypdf==6.1.1 openpyxl==3.1.5 python-docx==1.2.0 && apt-get update && apt-get install -y --no-install-recommends fonts-wqy-zenhei && rm -rf /var/lib/apt/lists/*
COPY runner.py /opt/runner.py
USER 65534:65534
WORKDIR /workspace
ENTRYPOINT ["/usr/bin/timeout","-k","2","25","python","-I","-B","/opt/runner.py"]
