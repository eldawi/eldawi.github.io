const imageInput = document.getElementById('imageInput');
const canvas = document.getElementById('editorCanvas');
const ctx = canvas.getContext('2d');
const simulateBtn = document.getElementById('simulateBtn');
const resetBtn = document.getElementById('resetBtn');
const removeBtn = document.getElementById('removeBtn');
const resultImage = document.getElementById('resultImage');
const resultPlaceholder = document.getElementById('resultPlaceholder');
const aiStatus = document.getElementById('aiStatus');

let imgObject = new Image();
let originalPoints = [];
let currentPoints = [];
let activePointIndex = -1;
let currentFilename = "";
let scaleFactor = 1;

// Config
const NODE_RADIUS = 6;
const NODE_COLOR = '#3b82f6';
const NODE_ACTIVE = '#ef4444';

imageInput.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    console.log("DEBUG: File selected, starting upload...");
    aiStatus.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Uploading & Analyzing...';
    
    const formData = new FormData();
    formData.append('file', file);

    try {
        const response = await fetch('/upload', { method: 'POST', body: formData });
        const data = await response.json();
        
        console.log("DEBUG: Server Response:", data);

        if (data.success) {
            currentFilename = data.filename;
            originalPoints = data.points;
            currentPoints = JSON.parse(JSON.stringify(data.points));
            
            // Set image source and wait for load
            imgObject.onload = () => {
                console.log("DEBUG: Image loaded into memory. Dimensions:", imgObject.width, imgObject.height);
                resizeCanvas();
                draw(); // Draw immediately after load
                
                // Enable UI
                simulateBtn.disabled = false;
                resetBtn.disabled = false;
                removeBtn.disabled = false;
                aiStatus.innerHTML = '<i class="fa-solid fa-check"></i> Analysis Complete';
                aiStatus.style.color = '#10b981';
            };
            
            imgObject.onerror = () => {
                console.error("DEBUG: Failed to load image from URL:", data.image_url);
                aiStatus.innerHTML = "Error: Browser could not load image.";
            };

            // Trigger load
            imgObject.src = data.image_url;
            
            resultImage.style.display = 'none';
            resultPlaceholder.style.display = 'block';
            imageInput.value = ''; 
        } else {
            console.error("DEBUG: Server returned error:", data.error);
            aiStatus.innerHTML = `<i class="fa-solid fa-triangle-exclamation"></i> ${data.error}`;
            aiStatus.style.color = '#ef4444';
        }
    } catch (err) {
        console.error("DEBUG: Network/JS Error:", err);
        aiStatus.innerHTML = 'Connection Error (See Console)';
    }
});

// Fix: Resize based on actual image aspect ratio, ensuring minimums
function resizeCanvas() {
    if (!imgObject.src) return;
    const container = canvas.parentElement;
    
    // Default to container width, but ensure it's not 0
    let newWidth = container.clientWidth || 300; 
    
    const aspect = imgObject.width / imgObject.height;
    let newHeight = newWidth / aspect;

    // Constrain to container height
    if (container.clientHeight > 0 && newHeight > container.clientHeight) {
        newHeight = container.clientHeight;
        newWidth = newHeight * aspect;
    }

    console.log(`DEBUG: Resizing canvas to ${newWidth}x${newHeight}`);

    canvas.width = newWidth;
    canvas.height = newHeight;
    scaleFactor = newWidth / imgObject.width;
}

function draw() {
    // Clear
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    // Safety check
    if (!imgObject.complete || imgObject.naturalWidth === 0) {
        return; 
    }
    
    // Draw Image
    ctx.drawImage(imgObject, 0, 0, canvas.width, canvas.height);

    // Draw Points
    currentPoints.forEach((p, index) => {
        const cx = p[0] * scaleFactor;
        const cy = p[1] * scaleFactor;

        ctx.beginPath();
        ctx.arc(cx, cy, NODE_RADIUS, 0, 2 * Math.PI);
        ctx.fillStyle = (index === activePointIndex) ? NODE_ACTIVE : NODE_COLOR;
        ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.stroke();
    });
}

// ... Rest of interactions (mousedown/mousemove) remain same ...
// ... Copy them from previous response or keep existing ...

function getMousePos(evt) {
    const rect = canvas.getBoundingClientRect();
    return {
        x: (evt.clientX - rect.left),
        y: (evt.clientY - rect.top)
    };
}

canvas.addEventListener('mousedown', (e) => {
    if (!imgObject.src) return;
    const pos = getMousePos(e);
    activePointIndex = currentPoints.findIndex(p => {
        const px = p[0] * scaleFactor;
        const py = p[1] * scaleFactor;
        return Math.sqrt((pos.x - px)**2 + (pos.y - py)**2) < 15;
    });
    draw();
});

canvas.addEventListener('mousemove', (e) => {
    if (!imgObject.src) return;
    if (activePointIndex !== -1) {
        const pos = getMousePos(e);
        currentPoints[activePointIndex][0] = pos.x / scaleFactor;
        currentPoints[activePointIndex][1] = pos.y / scaleFactor;
        draw();
    }
    const pos = getMousePos(e);
    const hit = currentPoints.some(p => {
        const px = p[0] * scaleFactor;
        const py = p[1] * scaleFactor;
        return Math.sqrt((pos.x - px)**2 + (pos.y - py)**2) < 15;
    });
    canvas.style.cursor = hit ? 'grab' : 'default';
});

canvas.addEventListener('mouseup', () => {
    activePointIndex = -1;
    draw();
});

removeBtn.addEventListener('click', () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    imgObject = new Image();
    currentFilename = "";
    originalPoints = [];
    currentPoints = [];
    simulateBtn.disabled = true;
    resetBtn.disabled = true;
    removeBtn.disabled = true;
    resultImage.style.display = 'none';
    resultPlaceholder.style.display = 'block';
    aiStatus.innerHTML = 'Waiting for input...';
    aiStatus.style.color = '#94a3b8';
});

resetBtn.addEventListener('click', () => {
    if (originalPoints.length === 0) return;
    currentPoints = JSON.parse(JSON.stringify(originalPoints));
    draw();
});

simulateBtn.addEventListener('click', async () => {
    simulateBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Processing...';
    simulateBtn.disabled = true;
    try {
        const response = await fetch('/simulate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                filename: currentFilename,
                src_points: originalPoints,
                dst_points: currentPoints
            })
        });
        const data = await response.json();
        if (data.success) {
            resultImage.src = data.image_b64;
            resultPlaceholder.style.display = 'none';
            resultImage.style.display = 'block';
        } else {
            alert("Simulation Error: " + data.error);
        }
    } catch (err) {
        console.error(err);
        alert("Network Error");
    } finally {
        simulateBtn.innerHTML = '<i class="fa-solid fa-wand-magic-sparkles"></i> Simulate Surgery';
        simulateBtn.disabled = false;
    }
});

window.addEventListener('resize', () => {
    resizeCanvas();
    draw();
});