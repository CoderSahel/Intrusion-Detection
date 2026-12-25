# Intrusion Detection

A small web app that finds people in a video or on your webcam and draws a box around each one. It uses Flask, OpenCV and the ready-made YOLOv8n model.

**Project website:** https://codersahel.github.io/Intrusion-Detection/. You can try the model there with your own photo, video or webcam, without installing anything.

## Run it

You need Python 3.9 or newer.

```bash
git clone https://github.com/CoderSahel/Intrusion-Detection.git
cd Intrusion-Detection
python3 -m venv .venv
source .venv/bin/activate    # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python flaskapp.py
```

Open http://localhost:5000. Use **Video** to upload a file, or **Live webcam** to use your browser's camera. There are sample videos in `static/files`.

The model file is included at `YOLO-Weights/yolov8n.pt`. If you lose it, download `yolov8n.pt` from the [Ultralytics releases](https://github.com/ultralytics/assets/releases).

## Settings

All are optional environment variables.

| Variable | Purpose | Default |
|---|---|---|
| `SECRET_KEY` | Signs visitor sessions | Random at each start |
| `MAX_UPLOAD_MB` | Largest upload | `200` |
| `HOST`, `PORT` | Where the server listens | `127.0.0.1`, `5000` |
| `FLASK_DEBUG` | `1` turns on debug mode. Never use it on a public server. | off |

If macOS says port 5000 is in use, run `PORT=5050 python flaskapp.py`.

## Tests

```bash
pip install pytest
python -m pytest
node --test tests/*.test.mjs
```

## Limits

- It finds people. It does not know who is allowed to be there, has no restricted zones and sends no alerts.
- The model was not trained for this project. It misses people who are far away, hidden or in the dark.
- An uploaded video stays in `instance/uploads` until the same visitor uploads another one.
- Browsers allow the webcam only on `localhost` or over HTTPS.
- This is Flask's development server. Put a real web server in front of it before making it public.

## Credits

The YOLOv8 model and `bus.jpg` come from [Ultralytics](https://github.com/ultralytics/ultralytics) (AGPL-3.0). The page templates began with a YOLOv8 lecture series, linked in the app's footer.
