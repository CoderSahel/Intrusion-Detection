// Turns a picture into YOLOv8 input, and YOLOv8 output into boxes.
export const SIZE = 640;

// Scale a picture to fit a 640 x 640 square and centre it.
export function fit(width, height, size = SIZE) {
  const scale = Math.min(size / width, size / height);
  const w = Math.round(width * scale), h = Math.round(height * scale);
  return { scale, w, h, left: Math.floor((size - w) / 2), top: Math.floor((size - h) / 2) };
}

// Canvas pixels (RGBA) to the model's layout: all red, then all green, then all blue, 0 to 1.
export function toInput(rgba) {
  const count = rgba.length / 4, input = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    input[i] = rgba[i * 4] / 255;
    input[i + count] = rgba[i * 4 + 1] / 255;
    input[i + count * 2] = rgba[i * 4 + 2] / 255;
  }
  return input;
}

export function overlap(a, b) {
  const w = Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1);
  const h = Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1);
  if (w <= 0 || h <= 0) return 0;
  const area = r => (r.x2 - r.x1) * (r.y2 - r.y1);
  return w * h / (area(a) + area(b) - w * h);
}

// Read people from the output, drop weak ones, and keep the best of overlapping boxes.
export function findPeople(data, [, rows, columns], placed, minimum, maxOverlap = 0.7) {
  const PERSON = 4; // rows 0-3 are the box, row 4 is the "person" score
  const found = [];
  for (let i = 0; i < columns; i++) {
    const score = data[PERSON * columns + i];
    if (score <= minimum) continue;
    let best = true;
    for (let r = PERSON + 1; r < rows && best; r++) best = data[r * columns + i] <= score;
    if (!best) continue;
    const [x, y, w, h] = [0, 1, 2, 3].map(r => data[r * columns + i]);
    found.push({
      score,
      x1: (x - w / 2 - placed.left) / placed.scale, y1: (y - h / 2 - placed.top) / placed.scale,
      x2: (x + w / 2 - placed.left) / placed.scale, y2: (y + h / 2 - placed.top) / placed.scale,
    });
  }
  found.sort((a, b) => b.score - a.score);
  const kept = [];
  for (const box of found) if (kept.every(k => overlap(k, box) <= maxOverlap)) kept.push(box);
  return kept;
}
