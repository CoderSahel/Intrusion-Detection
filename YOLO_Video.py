"""Find people in images and videos with YOLOv8."""
import threading
from functools import lru_cache
from pathlib import Path

import cv2

WEIGHTS = Path(__file__).resolve().parent / "YOLO-Weights" / "yolov8n.pt"
PERSON = 0  # class id of "person" in the COCO dataset
MIN_CONFIDENCE = 0.5
COLOR = (0, 204, 255)

# The model is shared by all requests and handles one frame at a time.
_model_lock = threading.Lock()


@lru_cache(maxsize=1)
def load_model():
    if not WEIGHTS.is_file():
        raise FileNotFoundError(
            f"Model weights not found at {WEIGHTS}. Download yolov8n.pt from "
            "https://github.com/ultralytics/assets/releases and put it there."
        )
    from ultralytics import YOLO

    return YOLO(str(WEIGHTS))


def detect_people(img):
    """Return a list of (x1, y1, x2, y2, confidence), one for each person."""
    with _model_lock:
        result = load_model()(img, classes=[PERSON], conf=MIN_CONFIDENCE, verbose=False)[0]
    return [
        (*(int(v) for v in box.xyxy[0]), float(box.conf[0]))
        for box in result.boxes
    ]


def draw_people(img, people):
    for x1, y1, x2, y2, conf in people:
        label = f"person {conf:.2f}"
        width, height = cv2.getTextSize(label, 0, fontScale=1, thickness=2)[0]
        cv2.rectangle(img, (x1, y1), (x2, y2), COLOR, 3)
        cv2.rectangle(img, (x1, y1), (x1 + width, y1 - height - 3), COLOR, -1, cv2.LINE_AA)
        cv2.putText(img, label, (x1, y1 - 2), 0, 1, (255, 255, 255), 1, cv2.LINE_AA)
    return img


def video_detection(path):
    """Yield each frame of a video with people marked, and stop at its end."""
    cap = cv2.VideoCapture(str(path))
    try:
        while True:
            success, img = cap.read()
            if not success:
                return
            yield draw_people(img, detect_people(img))
    finally:
        cap.release()


def is_readable_video(path):
    cap = cv2.VideoCapture(str(path))
    try:
        return cap.isOpened() and cap.read()[0]
    finally:
        cap.release()
