from fastapi import FastAPI, UploadFile, File
from fastapi.staticfiles import StaticFiles
from fastapi.responses import RedirectResponse
import os
import tempfile
from .detector import CatDetector

app = FastAPI(title="Cat Detection API")

# Initialize model
MODEL_PATH = os.environ.get("MODEL_PATH", "model.onnx")
if not os.path.exists(MODEL_PATH):
    # Try looking in parent directory for local dev
    parent_path = os.path.join(os.path.dirname(__file__), "..", "model.onnx")
    if os.path.exists(parent_path):
        MODEL_PATH = parent_path

try:
    detector = CatDetector(MODEL_PATH)
except Exception as e:
    print(f"Warning: Failed to load model at {MODEL_PATH}: {e}")
    detector = None

@app.post("/predict")
async def predict(file: UploadFile = File(...)):
    if not detector:
        return {"error": "Model not loaded"}
    
    # Save uploaded file temporarily
    with tempfile.NamedTemporaryFile(delete=False, suffix=".jpg") as temp:
        temp.write(await file.read())
        temp_path = temp.name
    
    try:
        # Run inference
        results = detector.predict(temp_path)
    finally:
        # Clean up
        if os.path.exists(temp_path):
            os.remove(temp_path)
            
    return {"predictions": results}

# Mount static files
static_dir = os.path.join(os.path.dirname(__file__), "static")
os.makedirs(static_dir, exist_ok=True)
app.mount("/static", StaticFiles(directory=static_dir), name="static")

@app.get("/")
async def root():
    return RedirectResponse(url="/static/index.html")
