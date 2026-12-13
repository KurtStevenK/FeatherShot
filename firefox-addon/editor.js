// Chrome extension copy of electron-app/renderer/app.js. Only the screenshot
// handoff (chrome.storage) and Save & Copy (download + clipboard) differ.

// --- State ---
let screenshotImage = null;
let tool = 'step-arrow'; // Default to counting arrows
let color = '#FF3B30';
let lineWidth = 4;
let zoomLevel = 2.0; // Magnifier zoom (1.5–5×)
let drawings = [];
let currentDraw = null;
let stepArrowCount = 0;
let stepRectCount = 0;
let abcArrowCount = 0;
let abcRectCount = 0;
let isDragging = false;
let cachedRect = null;
let cachedScaleX = 1;
let cachedScaleY = 1;
let renderRequested = false;
let editingTextId = null;
let draggingTextId = null;
let textDragStart = null;
let textPlaceStart = null;
let textDragOffset = { x: 0, y: 0 };

// letterLabel from ../shared/letterLabel.js (synced via npm run sync:shared)

// --- DOM ---
const canvas = document.getElementById('canvas');
const textEditor = document.getElementById('text-editor');
const ctx = canvas.getContext('2d');
const lineWidthSlider = document.getElementById('line-width');
const widthLabel = document.getElementById('width-label');

// Tool buttons
document.getElementById('tool-step-arrow').addEventListener('click', () => setTool('step-arrow'));
document.getElementById('tool-step-rect').addEventListener('click', () => setTool('step-rect'));
document.getElementById('tool-arrow').addEventListener('click', () => setTool('arrow'));
document.getElementById('tool-rect').addEventListener('click', () => setTool('rect'));
document.getElementById('tool-circle').addEventListener('click', () => setTool('circle'));
document.getElementById('tool-line').addEventListener('click', () => setTool('line'));
document.getElementById('tool-dashed-line').addEventListener('click', () => setTool('dashed-line'));
document.getElementById('tool-question-arrow').addEventListener('click', () => setTool('question-arrow'));
document.getElementById('tool-question-rect').addEventListener('click', () => setTool('question-rect'));
document.getElementById('tool-exclamation-arrow').addEventListener('click', () => setTool('exclamation-arrow'));
document.getElementById('tool-exclamation-rect').addEventListener('click', () => setTool('exclamation-rect'));
document.getElementById('tool-text').addEventListener('click', () => setTool('text'));
document.getElementById('tool-abc-arrow').addEventListener('click', () => setTool('abc-arrow'));
document.getElementById('tool-abc-rect').addEventListener('click', () => setTool('abc-rect'));
document.getElementById('tool-magnifier').addEventListener('click', () => setTool('magnifier'));

// Controls
const swatches = document.querySelectorAll('.swatch');
const customSwatch = document.querySelector('.swatch.custom');
function setColor(value, swatch) {
  color = value;
  swatches.forEach((s) => {
    s.classList.toggle('active', s === swatch);
    if (!s.classList.contains('custom')) s.setAttribute('aria-pressed', s === swatch);
  });
  if (swatch === customSwatch) customSwatch.style.setProperty('--swatch', value);
}
swatches.forEach((s) => {
  if (s.dataset.color) s.addEventListener('click', () => setColor(s.dataset.color, s));
});
document.getElementById('color-picker').addEventListener('input', (e) => setColor(e.target.value, customSwatch));
lineWidthSlider.addEventListener('input', (e) => {
  if (tool === 'magnifier') {
    zoomLevel = parseFloat(e.target.value);
    widthLabel.textContent = zoomLevel.toFixed(1) + '×';
  } else {
    lineWidth = parseInt(e.target.value);
    widthLabel.textContent = lineWidth + 'px';
  }
});

// Actions
document.getElementById('btn-undo').addEventListener('click', undo);
// Keep the text box focused until the click runs undo(), which ends the edit itself; otherwise the
// blur would drop an empty text first and Undo would then remove one annotation too many.
document.getElementById('btn-undo').addEventListener('mousedown', (e) => e.preventDefault());
document.getElementById('btn-clear').addEventListener('click', clearAll);
document.getElementById('btn-save').addEventListener('click', saveAndCopy);

document.getElementById('zoom-in').addEventListener('click', zoomIn);
document.getElementById('zoom-out').addEventListener('click', zoomOut);
document.getElementById('zoom-fit').addEventListener('click', () => setZoom('fit'));
document.getElementById('zoom-actual').addEventListener('click', () => setZoom(1));
if (navigator.platform.startsWith('Mac')) document.querySelector('#btn-save kbd').textContent = '⌘S';

// Keyboard shortcuts
const ZOOM_KEYS = { '+': zoomIn, '=': zoomIn, '-': zoomOut, '0': () => setZoom(1), '9': () => setZoom('fit') };
document.addEventListener('keydown', (e) => {
  // Save & Copy commits the text first, so it also works while a text annotation is being edited.
  if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); saveAndCopy(); return; }
  // Ctrl/Cmd with + - 0 9 zooms the view; without the modifier those keys select tools.
  if ((e.ctrlKey || e.metaKey) && !e.altKey && ZOOM_KEYS[e.key]) { e.preventDefault(); ZOOM_KEYS[e.key](); return; }
  // Otherwise the text box gets every key: tool keys are text there, and Ctrl+Z is its own undo.
  if (editingTextId) return;
  if (e.key === '1') setTool('step-arrow');
  if (e.key === '2') setTool('step-rect');
  if (e.key === '3' || e.key === 'a') setTool('arrow');
  if (e.key === '4' || e.key === 'r') setTool('rect');
  if (e.key === '5') setTool('circle');
  if (e.key === '6' || e.key === 'l') setTool('line');
  if (e.key === 'd' || e.key === 'D') setTool('dashed-line');
  if (e.key === '7') setTool('question-arrow');
  if (e.key === '8') setTool('question-rect');
  if (e.key === '-' || e.key === '_') setTool('exclamation-arrow');
  if (e.key === '=' || e.key === '+') setTool('exclamation-rect');
  if (e.key === 't' || e.key === 'T') setTool('text');
  if (e.key === '9') setTool('abc-arrow');
  if (e.key === '0') setTool('abc-rect');
  if (e.key === 'm' || e.key === 'M') setTool('magnifier');
  if ((e.ctrlKey || e.metaKey) && e.key === 'z') undo();
});

// --- Screenshot handoff ---
// background.js stores the capture (and the selected region, in CSS pixels) in
// chrome.storage.local before opening this page.
chrome.storage.local.get(['screenshotData', 'cropRegion'], (data) => {
  if (!data.screenshotData) return;
  chrome.storage.local.remove(['screenshotData', 'cropRegion']);
  const crop = data.cropRegion;
  if (!crop) { loadScreenshot(data.screenshotData); return; }
  const full = new Image();
  full.onload = () => {
    // The capture is at device pixel ratio, the crop coordinates are CSS pixels.
    const dpr = crop.dpr || 1;
    const sw = Math.round(crop.width * dpr), sh = Math.round(crop.height * dpr);
    const tmp = document.createElement('canvas');
    tmp.width = sw;
    tmp.height = sh;
    tmp.getContext('2d').drawImage(full, Math.round(crop.x * dpr), Math.round(crop.y * dpr), sw, sh, 0, 0, sw, sh);
    loadScreenshot(tmp.toDataURL('image/png'));
  };
  full.src = data.screenshotData;
});

function loadScreenshot(dataUrl) {
  const img = new Image();
  img.onload = () => {
    screenshotImage = img;
    canvas.width = img.width;
    canvas.height = img.height;
    render();
    applyZoom();
  };
  img.src = dataUrl;
}

// --- Zoom ---
// The same levels and rules as the macOS editor (Sources/EditorZoom.swift). 'fit' shows the
// screenshot at 1:1, shrunk to fit the window when it is bigger. Exports are always 1:1.
const ZOOM_LEVELS = [0.1, 0.25, 0.33, 0.5, 0.67, 0.75, 1, 1.25, 1.5, 2, 3, 4, 6, 8];
const container = document.getElementById('canvas-container');
let zoomMode = 'fit';
let displayScale = 1;

function fitScale() {
  const margin = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--canvas-margin')) || 0;
  const w = canvas.width / devicePixelRatio, h = canvas.height / devicePixelRatio;
  const availW = container.clientWidth - 2 * margin, availH = container.clientHeight - 2 * margin;
  if (w <= 0 || h <= 0 || availW <= 0 || availH <= 0) return 1;
  return Math.max(ZOOM_LEVELS[0], Math.min(1, availW / w, availH / h));
}

// Sizes the canvas for the zoom: 100% shows one screenshot pixel per screen pixel.
function applyZoom() {
  const previous = displayScale;
  displayScale = zoomMode === 'fit' ? fitScale() : zoomMode;
  canvas.style.width = `${canvas.width / devicePixelRatio * displayScale}px`;
  canvas.style.height = `${canvas.height / devicePixelRatio * displayScale}px`;
  document.getElementById('zoom-label').textContent = `${Math.round(displayScale * 100)}%`;
  document.getElementById('zoom-in').disabled = !ZOOM_LEVELS.some((l) => l > displayScale + 0.001);
  document.getElementById('zoom-out').disabled = !ZOOM_LEVELS.some((l) => l < displayScale - 0.001);
  for (const [id, active] of [['zoom-fit', zoomMode === 'fit'], ['zoom-actual', zoomMode === 1]]) {
    const btn = document.getElementById(id);
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', active);
  }
  // Keep the middle of the view in place.
  if (previous !== displayScale) {
    const ratio = displayScale / previous;
    container.scrollLeft = (container.scrollLeft + container.clientWidth / 2) * ratio - container.clientWidth / 2;
    container.scrollTop = (container.scrollTop + container.clientHeight / 2) * ratio - container.clientHeight / 2;
  }
  if (editingTextId) {
    cachedRect = canvas.getBoundingClientRect();
    cachedScaleX = canvas.width / cachedRect.width;
    cachedScaleY = canvas.height / cachedRect.height;
    const d = drawings.find((item) => item.id === editingTextId);
    if (d) positionTextEditor(d);
  }
}

function setZoom(mode) {
  zoomMode = mode === 'fit' ? 'fit' : Math.min(8, Math.max(0.1, mode));
  applyZoom();
}

function zoomIn() {
  const next = ZOOM_LEVELS.find((l) => l > displayScale + 0.001);
  if (next) setZoom(next);
}

function zoomOut() {
  const next = [...ZOOM_LEVELS].reverse().find((l) => l < displayScale - 0.001);
  if (next) setZoom(next);
}

window.addEventListener('resize', () => { if (zoomMode === 'fit') applyZoom(); });
// Ctrl+wheel and touchpad pinch zoom the screenshot, not the page.
container.addEventListener('wheel', (e) => {
  if (!e.ctrlKey && !e.metaKey) return;
  e.preventDefault();
  setZoom(displayScale * Math.exp(-e.deltaY * 0.01));
}, { passive: false });

// --- Drawing ---
canvas.addEventListener('mousedown', (e) => {
  if (tool === 'text') {
    commitTextEdit();
    cachedRect = canvas.getBoundingClientRect();
    cachedScaleX = canvas.width / cachedRect.width;
    cachedScaleY = canvas.height / cachedRect.height;
    const x = (e.clientX - cachedRect.left) * cachedScaleX;
    const y = (e.clientY - cachedRect.top) * cachedScaleY;
    textPlaceStart = { x, y };
    const hit = textHitAt(x, y);
    if (hit) {
      draggingTextId = hit.id;
      textDragOffset = { x: x - hit.startX, y: y - hit.startY };
      isDragging = true;
    } else {
      isDragging = false;
    }
    return;
  }
  isDragging = true;
  cachedRect = canvas.getBoundingClientRect();
  cachedScaleX = canvas.width / cachedRect.width;
  cachedScaleY = canvas.height / cachedRect.height;

  const x = (e.clientX - cachedRect.left) * cachedScaleX;
  const y = (e.clientY - cachedRect.top) * cachedScaleY;
  currentDraw = { tool, color, lineWidth, startX: x, startY: y, endX: x, endY: y };
  if (tool === 'magnifier') {
    currentDraw.zoom = zoomLevel;
  }
});

canvas.addEventListener('mousemove', (e) => {
  // Measured again on each move: zooming or scrolling mid-drag moves the canvas.
  if (cachedRect) {
    cachedRect = canvas.getBoundingClientRect();
    cachedScaleX = canvas.width / cachedRect.width;
    cachedScaleY = canvas.height / cachedRect.height;
  }
  if (tool === 'text' && draggingTextId) {
    const x = (e.clientX - cachedRect.left) * cachedScaleX;
    const y = (e.clientY - cachedRect.top) * cachedScaleY;
    const d = drawings.find((item) => item.id === draggingTextId);
    if (d) {
      d.startX = x - textDragOffset.x;
      d.startY = y - textDragOffset.y;
      if (editingTextId === draggingTextId) positionTextEditor(d);
      scheduleRender();
    }
    return;
  }
  if (!isDragging || !currentDraw) return;

  currentDraw.endX = (e.clientX - cachedRect.left) * cachedScaleX;
  currentDraw.endY = (e.clientY - cachedRect.top) * cachedScaleY;

  scheduleRender();
});

canvas.addEventListener('mouseup', (e) => {
  if (tool === 'text') {
    if (draggingTextId) {
      // A click without moving edits the text; a drag only moves it.
      const d = drawings.find((item) => item.id === draggingTextId);
      const moved = d && textPlaceStart
        ? Math.hypot(d.startX + textDragOffset.x - textPlaceStart.x, d.startY + textDragOffset.y - textPlaceStart.y)
        : Infinity;
      draggingTextId = null;
      textPlaceStart = null;
      isDragging = false;
      if (d && moved < 6) beginTextEdit(d);
      else render();
      return;
    }
    if (textPlaceStart) {
      cachedRect = canvas.getBoundingClientRect();
      cachedScaleX = canvas.width / cachedRect.width;
      cachedScaleY = canvas.height / cachedRect.height;
      const x = (e.clientX - cachedRect.left) * cachedScaleX;
      const y = (e.clientY - cachedRect.top) * cachedScaleY;
      const dist = Math.hypot(x - textPlaceStart.x, y - textPlaceStart.y);
      const hit = textHitAt(textPlaceStart.x, textPlaceStart.y);
      if (dist < 6 && hit) {
        beginTextEdit(hit);
      } else if (dist < 6) {
        const id = `text-${Date.now()}`;
        const fontSize = Math.max(18, lineWidth * 5);
        const top = y - (fontSize * TEXT_LINE_HEIGHT) / 2;
        const entry = { id, tool: 'text', color, lineWidth, startX: x, startY: top, endX: x, endY: top, text: '', fontSize };
        drawings.push(entry);
        beginTextEdit(entry);
        render();
        updateActionStates();
      }
      textPlaceStart = null;
    }
    return;
  }
  if (currentDraw) {
    if (currentDraw.tool === 'step-arrow') {
      stepArrowCount++;
      currentDraw.stepNumber = stepArrowCount;
    } else if (currentDraw.tool === 'step-rect') {
      stepRectCount++;
      currentDraw.stepNumber = stepRectCount;
    } else if (currentDraw.tool === 'abc-arrow') {
      abcArrowCount++;
      currentDraw.stepNumber = abcArrowCount;
    } else if (currentDraw.tool === 'abc-rect') {
      abcRectCount++;
      currentDraw.stepNumber = abcRectCount;
    }
    drawings.push(currentDraw);
    currentDraw = null;
  }
  isDragging = false;
  render();
  updateActionStates();
});

function scheduleRender() {
  if (renderRequested) return;
  renderRequested = true;
  requestAnimationFrame(() => {
    render();
    renderRequested = false;
  });
}

// --- Render ---
function render() {
  if (!screenshotImage) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(screenshotImage, 0, 0);

  // Draw completed
  let stepA = 0, stepR = 0, abcA = 0, abcR = 0;
  drawings.forEach(d => {
    if (d.tool === 'step-arrow') {
      stepA++;
      drawStepArrow(ctx, d.startX, d.startY, d.endX, d.endY, d.color, d.lineWidth, stepA);
    } else if (d.tool === 'step-rect') {
      stepR++;
      drawStepRect(ctx, d.startX, d.startY, d.endX, d.endY, d.color, d.lineWidth, stepR);
    } else if (d.tool === 'arrow') {
      drawArrow(ctx, d.startX, d.startY, d.endX, d.endY, d.color, d.lineWidth);
    } else if (d.tool === 'line') {
      drawLine(ctx, d.startX, d.startY, d.endX, d.endY, d.color, d.lineWidth);
    } else if (d.tool === 'dashed-line') {
      drawDashedLine(ctx, d.startX, d.startY, d.endX, d.endY, d.color, d.lineWidth);
    } else if (d.tool === 'question-arrow') {
      drawQuestionArrow(ctx, d.startX, d.startY, d.endX, d.endY, d.color, d.lineWidth);
    } else if (d.tool === 'question-rect') {
      drawQuestionRect(ctx, d.startX, d.startY, d.endX, d.endY, d.color, d.lineWidth);
    } else if (d.tool === 'exclamation-arrow') {
      drawExclamationArrow(ctx, d.startX, d.startY, d.endX, d.endY, d.color, d.lineWidth);
    } else if (d.tool === 'exclamation-rect') {
      drawExclamationRect(ctx, d.startX, d.startY, d.endX, d.endY, d.color, d.lineWidth);
    } else if (d.tool === 'text') {
      drawTextAnnotation(ctx, d);
    } else if (d.tool === 'abc-arrow') {
      abcA++;
      drawAbcArrow(ctx, d.startX, d.startY, d.endX, d.endY, d.color, d.lineWidth, abcA);
    } else if (d.tool === 'abc-rect') {
      abcR++;
      drawAbcRect(ctx, d.startX, d.startY, d.endX, d.endY, d.color, d.lineWidth, abcR);
    } else if (d.tool === 'circle') {
      drawEllipse(ctx, d.startX, d.startY, d.endX, d.endY, d.color, d.lineWidth);
    } else if (d.tool === 'magnifier') {
      drawMagnifier(ctx, d.startX, d.startY, d.endX, d.endY, d.color, d.lineWidth, d.zoom || 2.0);
    } else {
      drawRect(ctx, d.startX, d.startY, d.endX, d.endY, d.color, d.lineWidth);
    }
  });

  // Draw active
  if (currentDraw) {
    if (currentDraw.tool === 'step-arrow') {
      drawStepArrow(ctx, currentDraw.startX, currentDraw.startY, currentDraw.endX, currentDraw.endY, currentDraw.color, currentDraw.lineWidth, stepArrowCount + 1);
    } else if (currentDraw.tool === 'step-rect') {
      drawStepRect(ctx, currentDraw.startX, currentDraw.startY, currentDraw.endX, currentDraw.endY, currentDraw.color, currentDraw.lineWidth, stepRectCount + 1);
    } else if (currentDraw.tool === 'arrow') {
      drawArrow(ctx, currentDraw.startX, currentDraw.startY, currentDraw.endX, currentDraw.endY, currentDraw.color, currentDraw.lineWidth);
    } else if (currentDraw.tool === 'line') {
      drawLine(ctx, currentDraw.startX, currentDraw.startY, currentDraw.endX, currentDraw.endY, currentDraw.color, currentDraw.lineWidth);
    } else if (currentDraw.tool === 'dashed-line') {
      drawDashedLine(ctx, currentDraw.startX, currentDraw.startY, currentDraw.endX, currentDraw.endY, currentDraw.color, currentDraw.lineWidth);
    } else if (currentDraw.tool === 'question-arrow') {
      drawQuestionArrow(ctx, currentDraw.startX, currentDraw.startY, currentDraw.endX, currentDraw.endY, currentDraw.color, currentDraw.lineWidth);
    } else if (currentDraw.tool === 'question-rect') {
      drawQuestionRect(ctx, currentDraw.startX, currentDraw.startY, currentDraw.endX, currentDraw.endY, currentDraw.color, currentDraw.lineWidth);
    } else if (currentDraw.tool === 'exclamation-arrow') {
      drawExclamationArrow(ctx, currentDraw.startX, currentDraw.startY, currentDraw.endX, currentDraw.endY, currentDraw.color, currentDraw.lineWidth);
    } else if (currentDraw.tool === 'exclamation-rect') {
      drawExclamationRect(ctx, currentDraw.startX, currentDraw.startY, currentDraw.endX, currentDraw.endY, currentDraw.color, currentDraw.lineWidth);
    } else if (currentDraw.tool === 'abc-arrow') {
      drawAbcArrow(ctx, currentDraw.startX, currentDraw.startY, currentDraw.endX, currentDraw.endY, currentDraw.color, currentDraw.lineWidth, abcArrowCount + 1);
    } else if (currentDraw.tool === 'abc-rect') {
      drawAbcRect(ctx, currentDraw.startX, currentDraw.startY, currentDraw.endX, currentDraw.endY, currentDraw.color, currentDraw.lineWidth, abcRectCount + 1);
    } else if (currentDraw.tool === 'circle') {
      drawEllipse(ctx, currentDraw.startX, currentDraw.startY, currentDraw.endX, currentDraw.endY, currentDraw.color, currentDraw.lineWidth);
    } else if (currentDraw.tool === 'magnifier') {
      drawMagnifier(ctx, currentDraw.startX, currentDraw.startY, currentDraw.endX, currentDraw.endY, currentDraw.color, currentDraw.lineWidth, currentDraw.zoom || 2.0);
    } else {
      drawRect(ctx, currentDraw.startX, currentDraw.startY, currentDraw.endX, currentDraw.endY, currentDraw.color, currentDraw.lineWidth);
    }
  }
}

// --- Drawing Functions ---

function drawArrow(ctx, x1, y1, x2, y2, color, lw) {
  const headLength = 12 + lw * 1.5;
  const headAngle = Math.PI / 9; // 20 degrees
  const angle = Math.atan2(y2 - y1, x2 - x1);

  // Barb point
  const barbX = x2 - headLength * 0.8 * Math.cos(angle);
  const barbY = y2 - headLength * 0.8 * Math.sin(angle);

  // Shaft
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(barbX, barbY);
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  ctx.stroke();

  // Arrowhead
  const p1x = x2 - headLength * Math.cos(angle + headAngle);
  const p1y = y2 - headLength * Math.sin(angle + headAngle);
  const p2x = x2 - headLength * Math.cos(angle - headAngle);
  const p2y = y2 - headLength * Math.sin(angle - headAngle);

  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(p1x, p1y);
  ctx.lineTo(barbX, barbY);
  ctx.lineTo(p2x, p2y);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function drawLine(ctx, x1, y1, x2, y2, color, lw) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  ctx.stroke();
}

// Dashes 3× and gaps 2× the line width, the same pattern as the macOS and iPhone editors.
function drawDashedLine(ctx, x1, y1, x2, y2, color, lw) {
  ctx.save();
  ctx.setLineDash([lw * 3, lw * 2]);
  drawLine(ctx, x1, y1, x2, y2, color, lw);
  ctx.restore();
}

function drawStepArrow(ctx, x1, y1, x2, y2, color, lw, num) {
  drawArrow(ctx, x1, y1, x2, y2, color, lw);
  drawCircleLabel(ctx, x1, y1, color, lw, num.toString());
}

function drawRect(ctx, x1, y1, x2, y2, color, lw) {
  ctx.beginPath();
  ctx.rect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.stroke();
}

function drawStepRect(ctx, x1, y1, x2, y2, color, lw, num) {
  drawRect(ctx, x1, y1, x2, y2, color, lw);
  const cx = Math.min(x1, x2);
  const cy = Math.min(y1, y2);
  drawCircleLabel(ctx, cx, cy, color, lw, num.toString());
}

function drawQuestionArrow(ctx, x1, y1, x2, y2, color, lw) {
  drawArrow(ctx, x1, y1, x2, y2, color, lw);
  drawCircleLabel(ctx, x1, y1, color, lw, '?');
}

function drawQuestionRect(ctx, x1, y1, x2, y2, color, lw) {
  drawRect(ctx, x1, y1, x2, y2, color, lw);
  const cx = Math.min(x1, x2);
  const cy = Math.min(y1, y2);
  drawCircleLabel(ctx, cx, cy, color, lw, '?');
}

function drawExclamationArrow(ctx, x1, y1, x2, y2, color, lw) {
  drawArrow(ctx, x1, y1, x2, y2, color, lw);
  drawCircleLabel(ctx, x1, y1, color, lw, '!');
}

function drawExclamationRect(ctx, x1, y1, x2, y2, color, lw) {
  drawRect(ctx, x1, y1, x2, y2, color, lw);
  const cx = Math.min(x1, x2);
  const cy = Math.min(y1, y2);
  drawCircleLabel(ctx, cx, cy, color, lw, '!');
}

// Text annotations: (startX, startY) is the top-left corner; lines are TEXT_LINE_HEIGHT × fontSize apart.
// The text box uses the same font and line height, so typing looks like the saved result.
const TEXT_LINE_HEIGHT = 1.25;
const TEXT_FONT = `-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif`;

function textFont(d) {
  return `600 ${d.fontSize || 24}px ${TEXT_FONT}`;
}

function textLines(d) {
  return (d.text || '').split('\n');
}

function textBounds(d) {
  const fs = d.fontSize || 24;
  ctx.save();
  ctx.font = textFont(d);
  const width = Math.max(fs, ...textLines(d).map((line) => ctx.measureText(line).width));
  ctx.restore();
  return { x: d.startX, y: d.startY, w: width, h: textLines(d).length * fs * TEXT_LINE_HEIGHT };
}

function drawTextAnnotation(ctx, d) {
  if (editingTextId === d.id) return;
  const fs = d.fontSize || 24;
  ctx.font = textFont(d);
  ctx.fillStyle = d.color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  textLines(d).forEach((line, i) => {
    ctx.fillText(line, d.startX, d.startY + (i + 0.5) * fs * TEXT_LINE_HEIGHT);
  });
}

function textHitAt(x, y) {
  for (let i = drawings.length - 1; i >= 0; i--) {
    const d = drawings[i];
    if (d.tool !== 'text') continue;
    const b = textBounds(d);
    const pad = (d.fontSize || 24) * 0.3;
    if (x >= b.x - pad && x <= b.x + b.w + pad && y >= b.y - pad && y <= b.y + b.h + pad) {
      return d;
    }
  }
  return null;
}

function positionTextEditor(d) {
  if (!textEditor || !cachedRect) return;
  // Relative to #canvas-wrap, which scrolls with the canvas.
  const fs = (d.fontSize || 24) / cachedScaleX;
  textEditor.style.left = `${d.startX / cachedScaleX}px`;
  textEditor.style.top = `${d.startY / cachedScaleY}px`;
  textEditor.style.color = d.color;
  textEditor.style.font = `600 ${fs}px ${TEXT_FONT}`;
  textEditor.style.lineHeight = String(TEXT_LINE_HEIGHT);
  sizeTextEditor(fs);
}

// The box grows with the text: one row per line, as wide as the longest line.
function sizeTextEditor(fs) {
  const lines = (textEditor.value || '').split('\n');
  ctx.save();
  ctx.font = `600 ${fs}px ${TEXT_FONT}`;
  const width = Math.max(...lines.map((line) => ctx.measureText(line).width));
  ctx.restore();
  textEditor.style.width = `${Math.ceil(width + fs * 1.2)}px`;
  textEditor.style.height = `${Math.ceil(lines.length * fs * TEXT_LINE_HEIGHT)}px`;
}

function beginTextEdit(d) {
  editingTextId = d.id;
  textEditor.classList.remove('text-editor-hidden');
  textEditor.value = d.text || '';
  positionTextEditor(d);
  render();
  textEditor.focus();
  // Editing an existing text puts the cursor at its end; a new text starts empty.
  textEditor.setSelectionRange(textEditor.value.length, textEditor.value.length);
}

// Ends the open text edit. Returns 'removed' when an empty text was dropped, so Undo can stop there.
function commitTextEdit() {
  if (!editingTextId) return null;
  const idx = drawings.findIndex((d) => d.id === editingTextId);
  if (idx === -1) {
    hideTextEditor();
    return null;
  }
  // Keep inner line breaks; drop trailing spaces and blank lines at the end. Blank lines at the
  // start move the text down instead, so it stays where it was typed.
  const value = (textEditor.value || '').replace(/[ \t]+$/gm, '').replace(/\n+$/, '');
  const leading = (value.match(/^\n*/) || [''])[0].length;
  const trimmed = value.trim() ? value.slice(leading) : '';
  let outcome = 'kept';
  if (!trimmed) {
    drawings.splice(idx, 1);
    outcome = 'removed';
  } else {
    const d = drawings[idx];
    d.text = trimmed;
    d.startY += leading * (d.fontSize || 24) * TEXT_LINE_HEIGHT;
  }
  hideTextEditor();
  render();
  updateActionStates();
  return outcome;
}

function hideTextEditor() {
  editingTextId = null;
  if (textEditor) {
    textEditor.classList.add('text-editor-hidden');
    textEditor.blur();
  }
}

textEditor.addEventListener('blur', () => commitTextEdit());
textEditor.addEventListener('keydown', (e) => {
  // Enter finishes, Shift+Enter adds a line, Esc finishes too (not while an IME is composing).
  if (e.isComposing) return;
  if ((e.key === 'Enter' && !e.shiftKey) || e.key === 'Escape') {
    e.preventDefault();
    commitTextEdit();
  }
});
textEditor.addEventListener('input', () => {
  const d = drawings.find((item) => item.id === editingTextId);
  if (d) sizeTextEditor((d.fontSize || 24) / cachedScaleX);
});

function drawAbcArrow(ctx, x1, y1, x2, y2, color, lw, num) {
  drawArrow(ctx, x1, y1, x2, y2, color, lw);
  drawCircleLabel(ctx, x1, y1, color, lw, letterLabel(num));
}

function drawAbcRect(ctx, x1, y1, x2, y2, color, lw, num) {
  drawRect(ctx, x1, y1, x2, y2, color, lw);
  const cx = Math.min(x1, x2);
  const cy = Math.min(y1, y2);
  drawCircleLabel(ctx, cx, cy, color, lw, letterLabel(num));
}

function drawEllipse(ctx, x1, y1, x2, y2, color, lw) {
  const cx = (x1 + x2) / 2;
  const cy = (y1 + y2) / 2;
  const rx = Math.abs(x2 - x1) / 2;
  const ry = Math.abs(y2 - y1) / 2;
  if (rx < 1 || ry < 1) return;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  ctx.stroke();
}

// Magnifier tool — draws a circular zoom lens showing magnified screenshot content
function drawMagnifier(ctx, x1, y1, x2, y2, color, lw, zoom) {
  if (!screenshotImage) return;
  
  // Center is start point, radius is distance to end point
  const dx = x2 - x1;
  const dy = y2 - y1;
  const radius = Math.sqrt(dx * dx + dy * dy);
  if (radius < 5) return;

  const centerX = x1;
  const centerY = y1;

  // Source region from the original screenshot (before any annotations)
  // Account for possible difference between canvas size and image size
  const imgW = screenshotImage.width || screenshotImage.naturalWidth;
  const imgH = screenshotImage.height || screenshotImage.naturalHeight;
  const scaleImgX = imgW / canvas.width;
  const scaleImgY = imgH / canvas.height;
  
  // Map center from canvas coordinates to image coordinates
  const imgCenterX = centerX * scaleImgX;
  const imgCenterY = centerY * scaleImgY;
  
  // Source sample region in image coordinates
  const srcRadiusX = (radius / zoom) * scaleImgX;
  const srcRadiusY = (radius / zoom) * scaleImgY;
  const srcX = Math.round(imgCenterX - srcRadiusX);
  const srcY = Math.round(imgCenterY - srcRadiusY);
  const srcW = Math.round(srcRadiusX * 2);
  const srcH = Math.round(srcRadiusY * 2);

  ctx.save();

  // Clip to circle
  ctx.beginPath();
  ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
  ctx.clip();

  // Draw the magnified portion of the ORIGINAL screenshot
  ctx.drawImage(
    screenshotImage,
    srcX, srcY, srcW, srcH,              // source rect from screenshot (image coords)
    centerX - radius, centerY - radius,  // dest position (canvas coords)
    radius * 2, radius * 2              // dest size (fills the circle)
  );

  ctx.restore();

  // Draw border ring
  ctx.beginPath();
  ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(3, lw);
  ctx.stroke();

  // Draw crosshair at center
  const crossSize = 6;
  ctx.beginPath();
  ctx.moveTo(centerX - crossSize, centerY);
  ctx.lineTo(centerX + crossSize, centerY);
  ctx.moveTo(centerX, centerY - crossSize);
  ctx.lineTo(centerX, centerY + crossSize);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

// Shared helper: draw a filled circle with a text label at (x, y)
function drawCircleLabel(ctx, x, y, color, lw, label) {
  const radius = Math.max(12, lw * 3);

  // Circle
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();

  // Label text — shrink font for multi-char labels
  const fontSize = label.length > 1 ? radius * 0.9 : radius * 1.2;
  ctx.fillStyle = '#fff';
  ctx.font = `bold ${fontSize}px -apple-system, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x, y);
}

// --- Actions ---
function setTool(t) {
  if (tool === 'text' && t !== 'text') commitTextEdit();
  tool = t;
  document.querySelectorAll('.tool-btn').forEach(b => {
    const isActive = b.id === 'tool-' + t;
    b.classList.toggle('active', isActive);
    b.setAttribute('aria-pressed', isActive);
  });

  // Switch slider between line-width mode and zoom mode
  if (t === 'magnifier') {
    lineWidthSlider.min = '1.5';
    lineWidthSlider.max = '5';
    lineWidthSlider.step = '0.5';
    lineWidthSlider.value = zoomLevel.toString();
    lineWidthSlider.title = 'Zoom Level';
    lineWidthSlider.setAttribute('aria-label', 'Zoom Level');
    widthLabel.textContent = zoomLevel.toFixed(1) + '×';
  } else {
    lineWidthSlider.min = '2';
    lineWidthSlider.max = '15';
    lineWidthSlider.step = '1';
    lineWidthSlider.value = lineWidth.toString();
    lineWidthSlider.title = 'Line Width';
    lineWidthSlider.setAttribute('aria-label', 'Line Width');
    widthLabel.textContent = lineWidth + 'px';
  }
}

function undo() {
  // With a text box open, Undo first ends it; an empty one being dropped is the whole undo.
  if (commitTextEdit() === 'removed') return;
  if (drawings.length > 0) {
    const removed = drawings.pop();
    if (removed.tool === 'step-arrow') stepArrowCount = Math.max(0, stepArrowCount - 1);
    if (removed.tool === 'step-rect') stepRectCount = Math.max(0, stepRectCount - 1);
    if (removed.tool === 'abc-arrow') abcArrowCount = Math.max(0, abcArrowCount - 1);
    if (removed.tool === 'abc-rect') abcRectCount = Math.max(0, abcRectCount - 1);
    render();
    updateActionStates();
  }
}

function clearAll() {
  if (drawings.length === 0) return;
  if (!confirm('Are you sure you want to clear all annotations?')) return;

  drawings = [];
  stepArrowCount = 0;
  stepRectCount = 0;
  abcArrowCount = 0;
  abcRectCount = 0;
  render();
  updateActionStates();
}

function updateActionStates() {
  const hasDrawings = drawings.length > 0;
  const undoBtn = document.getElementById('btn-undo');
  const clearBtn = document.getElementById('btn-clear');
  undoBtn.disabled = !hasDrawings;
  clearBtn.disabled = !hasDrawings;
  // A disabled button says why it can't be used.
  undoBtn.title = hasDrawings ? 'Undo (Ctrl+Z)' : 'Nothing to undo';
  clearBtn.title = hasDrawings ? 'Clear All' : 'No annotations to clear';
}

function saveAndCopy() {
  const btn = document.getElementById('btn-save');
  const label = btn.querySelector('.label');
  const originalText = label.textContent;

  commitTextEdit();
  render();

  btn.disabled = true;
  label.textContent = 'Saving…';

  canvas.toBlob(async (blob) => {
    try {
      if (!blob) {
        throw new Error('Failed to export screenshot');
      }
      downloadBlob(blob);
      let copied = true;
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      } catch (clipErr) {
        // The download already happened; a blocked clipboard is not a failure.
        console.warn('Copy to clipboard failed:', clipErr);
        copied = false;
      }
      showSaveStatus('', false);
      label.textContent = copied ? '✓ Saved & Copied' : '✓ Saved';
      btn.classList.add('saved');
      setTimeout(() => {
        btn.classList.remove('saved');
        btn.disabled = false;
        label.textContent = originalText;
      }, 1500);
    } catch (err) {
      console.error('Save & Copy failed:', err);
      // Never fail silently: the toolbar shows why, and the button is usable again.
      showSaveStatus(err && err.message ? err.message : String(err), true);
      btn.disabled = false;
      label.textContent = originalText;
    }
  }, 'image/png');
}

function downloadBlob(blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.download = `FeatherShot_${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}.png`;
  link.href = url;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function showSaveStatus(message, isError) {
  const status = document.getElementById('save-status');
  if (!status) return;
  status.textContent = message;
  status.title = message;
  status.classList.toggle('error', Boolean(isError));
  status.hidden = !message;
}

// Initial state
updateActionStates();
