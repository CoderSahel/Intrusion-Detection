const button = document.getElementById('toggle');
const statusText = document.getElementById('status');
const canvas = document.getElementById('view');
const context = canvas.getContext('2d');
const token = document.querySelector('meta[name=csrf-token]').content;
const video = document.createElement('video');
video.muted = true;
video.playsInline = true;
let stream = null;

function stop(message = 'Camera is off.') {
  stream?.getTracks().forEach(track => track.stop());
  stream = null;
  button.textContent = 'Start camera';
  statusText.textContent = message;
}

function draw(people) {
  context.lineWidth = 3;
  context.font = '18px sans-serif';
  context.strokeStyle = context.fillStyle = '#ffcc00';
  for (const { box: [x1, y1, x2, y2], confidence } of people) {
    context.strokeRect(x1, y1, x2 - x1, y2 - y1);
    context.fillText(`person ${confidence}`, x1 + 4, Math.max(18, y1 - 6));
  }
}

async function run(active) {
  const frame = document.createElement('canvas');
  frame.width = canvas.width = video.videoWidth;
  frame.height = canvas.height = video.videoHeight;
  while (stream === active) {
    frame.getContext('2d').drawImage(video, 0, 0);
    const image = await new Promise(done => frame.toBlob(done, 'image/jpeg', 0.8));
    const response = await fetch('/detect', {
      method: 'POST', body: image,
      headers: { 'Content-Type': 'image/jpeg', 'X-CSRFToken': token },
    });
    if (!response.ok) throw new Error(`The server answered ${response.status}.`);
    const { people } = await response.json();
    if (stream !== active) return;
    context.drawImage(frame, 0, 0);
    draw(people);
    statusText.textContent = people.length === 1 ? '1 person found' : `${people.length} people found`;
  }
}

button.addEventListener('click', async () => {
  if (stream) return stop();
  button.disabled = true;
  try {
    if (!navigator.mediaDevices) throw new Error('Browsers allow the camera only on localhost or HTTPS.');
    const active = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } });
    stream = active;
    video.srcObject = active;
    await video.play();
    button.textContent = 'Stop camera';
    button.disabled = false;
    await run(active);
  } catch (error) {
    stop(`Stopped: ${error.message}`);
  }
  button.disabled = false;
});
