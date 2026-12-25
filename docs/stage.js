// Feeds a photo, a video or the camera to `analyse`, one frame at a time.
// Files and camera frames stay in this page: nothing is uploaded.
const MAX_SIDE = 1280;

const next = (target, event) => new Promise((resolve, reject) => {
  target.addEventListener(event, resolve, { once: true });
  target.addEventListener('error', () => reject(new Error('This browser cannot open that file.')), { once: true });
});

// step: seconds between video frames. Leave it out to follow normal playback.
export function createStage({ canvas, say, analyse, onChange = () => {}, step }) {
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const frame = document.createElement('canvas');
  let job = 0, camera = null, url = null, photo = false, refreshing = false, again = false;
  let last = Promise.resolve();

  // The model handles one frame at a time, so wait for the previous one.
  function takeTurn(position) {
    const turn = last.then(() => analyse(frame, position));
    last = turn.catch(() => {});
    return turn;
  }

  function stop() {
    job++;
    camera?.getTracks().forEach(track => track.stop());
    if (url) URL.revokeObjectURL(url);
    camera = url = null;
    onChange(false);
  }

  function grab(source, width, height) {
    const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
    frame.width = Math.round(width * scale);
    frame.height = Math.round(height * scale);
    frame.getContext('2d', { willReadFrequently: true }).drawImage(source, 0, 0, frame.width, frame.height);
  }

  async function show(mine, position) {
    const draw = await takeTurn(position);
    if (mine !== job) return;
    canvas.width = frame.width;
    canvas.height = frame.height;
    context.drawImage(frame, 0, 0);
    draw?.(context);
  }

  async function start(work) {
    stop();
    const mine = job;
    photo = false;
    onChange(true);
    try {
      await work(mine);
    } catch (error) {
      if (mine === job) say(error.name === 'NotAllowedError' ? 'The camera was not allowed.' : error.message, true);
    }
    if (mine === job) stop();
  }

  const openPhoto = address => start(async mine => {
    const image = new Image();
    image.src = address;
    await next(image, 'load');
    if (mine !== job) return;
    grab(image, image.naturalWidth, image.naturalHeight);
    await show(mine, 0);
    photo = mine === job;
  });

  const newVideo = () => Object.assign(document.createElement('video'), { muted: true, playsInline: true });

  const openVideo = address => start(async mine => {
    const video = newVideo();
    video.src = address;
    await next(video, 'loadeddata');
    if (!step) await video.play();
    for (let index = 0; mine === job; index++) {
      if (step) {
        if (index * step >= video.duration) break;
        if (index > 0) {
          const seeked = next(video, 'seeked');
          video.currentTime = index * step;
          await seeked;
        }
      } else if (video.ended) break;
      grab(video, video.videoWidth, video.videoHeight);
      await show(mine, index);
      await new Promise(done => setTimeout(done)); // let the page redraw
    }
    video.pause();
  });

  return {
    stop,
    openPhoto,
    openVideo,
    openFile(file) {
      const address = URL.createObjectURL(file);
      const done = (file.type.startsWith('image/') ? openPhoto : openVideo)(address);
      url = address; // after start(), which releases the previous file
      return done;
    },
    openCamera: () => start(async mine => {
      if (!navigator.mediaDevices) throw new Error('This browser does not offer a camera here.');
      const stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 } } });
      if (mine !== job) return stream.getTracks().forEach(track => track.stop());
      camera = stream;
      const video = newVideo();
      video.srcObject = stream;
      await video.play();
      for (let index = 0; mine === job; index++) {
        grab(video, video.videoWidth, video.videoHeight);
        await show(mine, index);
        await new Promise(done => setTimeout(done)); // let the page redraw
      }
    }),
    // Check the same photo again, for example after a setting changed.
    async refresh() {
      if (!photo) return;
      again = true;
      if (refreshing) return;
      refreshing = true;
      try {
        while (again && photo) {
          again = false;
          await show(job, 0);
        }
      } catch (error) {
        say(error.message, true);
      } finally {
        refreshing = false;
      }
    },
  };
}
