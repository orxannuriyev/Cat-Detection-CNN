# 🐱 Neko Vision — Cat Detection API

A containerized REST API that detects cats in images using a YOLOv8 ONNX model. Built with **FastAPI**, served via **Docker**, with a glassmorphism web UI for live inference.

---

## 📸 Demo

Upload any image through the web UI and the model will detect cats, draw bounding boxes, and return confidence scores in real time.

---

## 🚀 Quick Start

### Run with Docker (recommended)

```bash
docker pull orkhannuriyev/m7-03-cat-detection:v2
docker run --rm -p 8000:8000 orkhannuriyev/m7-03-cat-detection:v2
```

Then open [http://localhost:8000](http://localhost:8000) in your browser.

### Run locally

**Prerequisites:** Python 3.11+, your `model.onnx` file in the repo root.

```bash
pip install -r requirements.txt
python -m uvicorn src.main:app --host 0.0.0.0 --port 8000 --reload
```

---

## 🐳 Docker Image

| Property | Value |
|---|---|
| **Image** | `orkhannuriyev/m7-03-cat-detection:v2` |
| **Base** | `python:3.11-slim` (Debian 12) |
| **Size** | ~144 MB |
| **Architecture** | Multi-stage build |
| **User** | Non-root (`uid 1001`) |

```bash
# Pull
docker pull orkhannuriyev/m7-03-cat-detection:v2

# Run with web UI
docker run --rm -p 8000:8000 orkhannuriyev/m7-03-cat-detection:v2

# Verify image labels
docker inspect orkhannuriyev/m7-03-cat-detection:v2 --format '{{json .Config.Labels}}'

# Confirm non-root user
docker run --rm --entrypoint /bin/sh orkhannuriyev/m7-03-cat-detection:v2 -c id
```

**Sample run output:**
```
INFO:     Started server process
INFO:     Application startup complete.
INFO:     Uvicorn running on http://0.0.0.0:8000
```

---

## 📡 API Reference

### `POST /predict`

Upload an image and receive bounding box predictions.

**Request:**
```bash
curl -X POST http://localhost:8000/predict \
  -F "file=@your-cat-image.jpg"
```

**Response:**
```json
{
  "predictions": [
    {
      "xmin": 142.3,
      "ymin": 89.1,
      "xmax": 410.7,
      "ymax": 356.4,
      "confidence": 0.94,
      "class": "cat"
    }
  ]
}
```

### `GET /`

Redirects to the web UI at `/static/index.html`.

### `GET /docs`

Interactive Swagger UI for the API.

---

## 🗂️ Project Structure

```
├── Dockerfile              # Multi-stage build (builder + runtime)
├── .dockerignore           # Excludes dev artifacts from build context
├── .gitignore              # Excludes model.onnx and OS junk
├── requirements.txt        # Python dependencies
├── DOCKERFILE_NOTES.md     # Architectural decisions & build notes
└── src/
    ├── main.py             # FastAPI app & /predict endpoint
    ├── detector.py         # ONNX inference + letterbox preprocessing
    ├── check_model.c       # C binary that validates model.onnx at build time
    └── static/
        ├── index.html      # Glassmorphism web UI
        ├── style.css       # Dark theme + animations
        └── script.js       # Drag-and-drop, fetch, canvas bounding boxes
```

> **Note:** `model.onnx` is gitignored and must be placed in the repo root before building locally or via Docker. The Dockerfile validates the model at build time and bakes it into the image.

---

## 🏗️ How It Works

### Inference Pipeline

1. Image uploaded via `POST /predict` (multipart form)
2. Saved to a temp file → passed to `CatDetector`
3. **Letterbox resize** to 640×640 (preserves aspect ratio with gray padding)
4. Normalized to `[0, 1]` → transposed to NCHW for ONNX Runtime
5. Output shape `(300, 6)` → filtered by confidence threshold (default 0.25)
6. Bounding boxes remapped from model space back to original image pixels
7. JSON response returned → UI draws boxes on `<canvas>`

### Multi-stage Docker Build

| Stage | Base | Purpose |
|---|---|---|
| `builder` | `debian:12-slim` | Download ONNX Runtime, compile `check_model.c`, validate `model.onnx` |
| `runtime` | `python:3.11-slim` | Copy only the binary, `.so` libs, model, and Python app — no compilers |

---

## ⚙️ Configuration

| Environment Variable | Default | Description |
|---|---|---|
| `MODEL_PATH` | `model.onnx` | Path to the ONNX model file |

Confidence threshold and image size can be adjusted in [`src/detector.py`](src/detector.py):

```python
CatDetector(onnx_path, imgsz=640, conf=0.25)
```

---

## 📦 Dependencies

```
fastapi
uvicorn
python-multipart
onnxruntime
Pillow
numpy
```

---

## 👤 Author

**Orkhan Nuriyev** — [@orkhannuriyev](https://hub.docker.com/u/orkhannuriyev)
