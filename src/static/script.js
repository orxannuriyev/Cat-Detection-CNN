document.addEventListener('DOMContentLoaded', () => {
    const uploadArea = document.getElementById('upload-area');
    const fileInput = document.getElementById('file-input');
    const resultArea = document.getElementById('result-area');
    const loading = document.getElementById('loading');
    const previewImage = document.getElementById('preview-image');
    const canvas = document.getElementById('bounding-box-canvas');
    const ctx = canvas.getContext('2d');
    
    const detectBtn = document.getElementById('detect-btn');
    const resetBtn = document.getElementById('reset-btn');
    const statusText = document.getElementById('status-text');
    const detectionCount = document.getElementById('detection-count');

    let currentFile = null;

    // --- Event Listeners for Upload Area ---
    uploadArea.addEventListener('click', () => fileInput.click());

    uploadArea.addEventListener('dragover', (e) => {
        e.preventDefault();
        uploadArea.classList.add('dragover');
    });

    uploadArea.addEventListener('dragleave', () => {
        uploadArea.classList.remove('dragover');
    });

    uploadArea.addEventListener('drop', (e) => {
        e.preventDefault();
        uploadArea.classList.remove('dragover');
        if (e.dataTransfer.files.length) {
            handleFile(e.dataTransfer.files[0]);
        }
    });

    fileInput.addEventListener('change', (e) => {
        if (e.target.files.length) {
            handleFile(e.target.files[0]);
        }
    });

    // --- Reset and Detect Buttons ---
    resetBtn.addEventListener('click', () => {
        uploadArea.classList.remove('hidden');
        resultArea.classList.add('hidden');
        fileInput.value = '';
        currentFile = null;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        detectionCount.classList.add('hidden');
    });

    detectBtn.addEventListener('click', async () => {
        if (!currentFile) return;

        // UI State: Loading
        detectBtn.disabled = true;
        resetBtn.disabled = true;
        statusText.textContent = "Analyzing pixels...";
        
        // Clear previous canvas
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        detectionCount.classList.add('hidden');

        try {
            const formData = new FormData();
            formData.append('file', currentFile);

            const response = await fetch('/predict', {
                method: 'POST',
                body: formData
            });

            if (!response.ok) {
                throw new Error(`HTTP Error: ${response.status}`);
            }

            const data = await response.json();
            
            if (data.error) {
                throw new Error(data.error);
            }

            drawResults(data.predictions);
        } catch (error) {
            console.error('Detection failed:', error);
            statusText.textContent = `Error: ${error.message}`;
            statusText.style.color = '#ef4444'; // Error red
        } finally {
            detectBtn.disabled = false;
            resetBtn.disabled = false;
        }
    });

    // --- Core Functions ---
    function handleFile(file) {
        if (!file.type.startsWith('image/')) {
            alert('Please select a valid image file.');
            return;
        }

        currentFile = file;
        const objectUrl = URL.createObjectURL(file);
        
        // Setup image preview
        previewImage.onload = () => {
            // Once image is loaded, match canvas size to image display size
            matchCanvasToImage();
            URL.revokeObjectURL(objectUrl);
        };
        previewImage.src = objectUrl;

        // UI State changes
        uploadArea.classList.add('hidden');
        resultArea.classList.remove('hidden');
        statusText.textContent = "Ready to analyze";
        statusText.style.color = "var(--text-muted)";
    }

    function matchCanvasToImage() {
        // Match canvas logical size to image actual rendered size
        canvas.width = previewImage.clientWidth;
        canvas.height = previewImage.clientHeight;
        
        // Position it exactly over the image
        canvas.style.top = previewImage.offsetTop + 'px';
        canvas.style.left = previewImage.offsetLeft + 'px';
    }

    // Adjust canvas on window resize
    window.addEventListener('resize', () => {
        if (!resultArea.classList.contains('hidden') && previewImage.src) {
            // We should redraw, but for simplicity we'll just clear and match
            // A more robust approach would save the predictions and redraw them
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            matchCanvasToImage();
            statusText.textContent = "Resize cleared boxes. Run detect again.";
            detectionCount.classList.add('hidden');
        }
    });

    function drawResults(predictions) {
        // Re-sync canvas to image just in case
        matchCanvasToImage();

        statusText.textContent = "Analysis complete";
        statusText.style.color = "var(--text-muted)";
        
        detectionCount.textContent = `${predictions.length} detected`;
        detectionCount.classList.remove('hidden');

        // Original image dimensions that the model used for predictions
        const imgNaturalW = previewImage.naturalWidth;
        const imgNaturalH = previewImage.naturalHeight;
        
        // Rendered image dimensions
        const imgDisplayW = previewImage.clientWidth;
        const imgDisplayH = previewImage.clientHeight;
        
        // Scale factors to map original pixel coordinates to rendered canvas coordinates
        const scaleX = imgDisplayW / imgNaturalW;
        const scaleY = imgDisplayH / imgNaturalH;

        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.lineWidth = 3;
        ctx.font = '600 16px Outfit, sans-serif';
        ctx.textBaseline = 'top';

        predictions.forEach(pred => {
            // Scale coordinates
            let x = pred.xmin * scaleX;
            let y = pred.ymin * scaleY;
            let width = (pred.xmax - pred.xmin) * scaleX;
            let height = (pred.ymax - pred.ymin) * scaleY;

            // Box color
            const boxColor = getComputedStyle(document.documentElement).getPropertyValue('--box-color').trim() || '#10b981';
            
            // Prevent clipping by clamping the box within the canvas
            const lw = ctx.lineWidth;
            if (x < lw / 2) x = lw / 2;
            if (y < lw / 2) y = lw / 2;
            if (x + width > canvas.width - lw / 2) width = canvas.width - x - lw / 2;
            if (y + height > canvas.height - lw / 2) height = canvas.height - y - lw / 2;

            // Draw Box
            ctx.strokeStyle = boxColor;
            ctx.strokeRect(x, y, width, height);

            // Draw Background for Text
            const label = `${pred.class} ${Math.round(pred.confidence * 100)}%`;
            const textWidth = ctx.measureText(label).width;
            
            // Adjust label position if it goes off the top
            let labelY = y - 24;
            let textY = y - 20;
            if (labelY < 0) {
                // Draw inside the box instead
                labelY = y;
                textY = y + 4;
            }
            
            ctx.fillStyle = boxColor;
            ctx.fillRect(x, labelY, textWidth + 10, 24);

            // Draw Text
            ctx.fillStyle = '#ffffff';
            ctx.fillText(label, x + 5, textY);
        });
    }
});
