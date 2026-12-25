import { createStage } from './stage.js?v=1';
import { SIZE, fit, toInput, findPeople } from './yolo.js?v=1';

const $ = id => document.getElementById(id);
const say = (text, bad = false) => { $('status').textContent = text; $('status').classList.toggle('bad', bad); };
let session;

async function loadModel() {
  if (!window.ort) throw new Error('The model runner could not be loaded. Check your connection and reload the page.');
  say('Loading the model, about 13 MB plus its runner. This happens once…');
  ort.env.wasm.numThreads = 1;
  return ort.InferenceSession.create('model/yolov8n.onnx', { executionProviders: ['wasm'] });
}

const square = document.createElement('canvas');
square.width = square.height = SIZE;
const pen = square.getContext('2d', { willReadFrequently: true });

async function analyse(frame) {
  session ??= loadModel().catch(error => { session = undefined; throw error; });
  const model = await session;
  const place = fit(frame.width, frame.height);
  pen.fillStyle = 'rgb(114,114,114)';
  pen.fillRect(0, 0, SIZE, SIZE);
  pen.drawImage(frame, place.left, place.top, place.w, place.h);
  const input = new ort.Tensor('float32', toInput(pen.getImageData(0, 0, SIZE, SIZE).data), [1, 3, SIZE, SIZE]);
  const began = performance.now();
  const output = (await model.run({ [model.inputNames[0]]: input }))[model.outputNames[0]];
  const people = findPeople(output.data, output.dims, place, $('confidence').value / 100);
  const time = Math.round(performance.now() - began);
  return context => {
    const line = Math.max(2, frame.width / 250), size = Math.max(13, frame.width / 38);
    context.lineWidth = line;
    context.font = `600 ${size}px sans-serif`;
    for (const p of people) {
      const label = `person ${p.score.toFixed(2)}`, top = Math.max(size * 1.3, p.y1);
      context.strokeStyle = context.fillStyle = '#ffcc00';
      context.strokeRect(p.x1, p.y1, p.x2 - p.x1, p.y2 - p.y1);
      context.fillRect(p.x1 - line / 2, top - size * 1.3, context.measureText(label).width + size * .6, size * 1.3);
      context.fillStyle = '#111';
      context.fillText(label, p.x1 + size * .25, top - size * .32);
    }
    say(`${people.length === 0 ? 'Nobody' : people.length === 1 ? '1 person' : `${people.length} people`} found. This frame took ${time} ms.`);
  };
}

const stage = createStage({
  canvas: $('view'), say, analyse,
  onChange: busy => { $('stop').hidden = !busy; },
});

$('sample').onclick = () => stage.openPhoto('sample.jpg');
$('file').onchange = event => {
  if (event.target.files[0]) stage.openFile(event.target.files[0]);
  event.target.value = '';
};
$('camera').onclick = () => stage.openCamera();
$('stop').onclick = () => { stage.stop(); say('Stopped.'); };
$('confidence').oninput = () => {
  $('confidence-value').textContent = `${$('confidence').value}%`;
  stage.refresh();
};
