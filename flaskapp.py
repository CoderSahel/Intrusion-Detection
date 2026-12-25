import os
import secrets
import uuid
from pathlib import Path

import cv2
import numpy as np
from flask import Flask, Response, abort, jsonify, render_template, request, session
from flask_wtf import CSRFProtect, FlaskForm
from flask_wtf.file import FileAllowed, FileField, FileRequired
from werkzeug.utils import secure_filename
from wtforms import SubmitField

from YOLO_Video import detect_people, is_readable_video, video_detection

VIDEO_TYPES = ["mp4", "avi", "mov", "mkv", "webm"]
MAX_CAMERA_PIXELS = 1920 * 1080

app = Flask(__name__)
# Without SECRET_KEY, sessions end when the server restarts.
app.config["SECRET_KEY"] = os.environ.get("SECRET_KEY") or secrets.token_hex(32)
app.config["MAX_CONTENT_LENGTH"] = int(os.environ.get("MAX_UPLOAD_MB", "200")) * 1024 * 1024
app.config["UPLOAD_FOLDER"] = os.path.join(app.instance_path, "uploads")
CSRFProtect(app)


class UploadFileForm(FlaskForm):
    file = FileField(
        "Video file",
        validators=[
            FileRequired("Choose a video first."),
            FileAllowed(VIDEO_TYPES, "Use a video file: " + ", ".join(VIDEO_TYPES) + "."),
        ],
    )
    submit = SubmitField("Find people")


def uploaded_video():
    """Path of this visitor's uploaded video, or None."""
    name = session.get("video")
    if not name:
        return None
    path = Path(app.config["UPLOAD_FOLDER"]) / secure_filename(name)
    return path if path.is_file() else None


def forget_video():
    path = uploaded_video()
    if path:
        path.unlink(missing_ok=True)
    session.pop("video", None)


def generate_frames(path):
    for img in video_detection(path):
        ok, buffer = cv2.imencode(".jpg", img)
        if ok:
            yield b"--frame\r\nContent-Type: image/jpeg\r\n\r\n" + buffer.tobytes() + b"\r\n"


@app.route("/")
@app.route("/home")
def home():
    return render_template("indexproject.html")


@app.route("/webcam")
def webcam():
    return render_template("ui.html")


@app.route("/FrontPage", methods=["GET", "POST"])
def front():
    form = UploadFileForm()
    if form.validate_on_submit():
        forget_video()
        folder = Path(app.config["UPLOAD_FOLDER"])
        folder.mkdir(parents=True, exist_ok=True)
        # The visitor's file name is not used, so uploads cannot overwrite each other.
        name = uuid.uuid4().hex + Path(form.file.data.filename).suffix.lower()
        form.file.data.save(folder / name)
        if is_readable_video(folder / name):
            session["video"] = name
        else:
            (folder / name).unlink()
            form.file.errors = [*form.file.errors, "This file could not be read as a video."]
    return render_template("videoprojectnew.html", form=form, has_video=uploaded_video() is not None)


@app.route("/video")
def video():
    path = uploaded_video()
    if path is None:
        abort(404, "Upload a video first.")
    return Response(generate_frames(path), mimetype="multipart/x-mixed-replace; boundary=frame")


@app.route("/detect", methods=["POST"])
def detect():
    """Take one camera frame as an image and return the people in it."""
    img = cv2.imdecode(np.frombuffer(request.get_data(), np.uint8), cv2.IMREAD_COLOR) if request.content_length else None
    if img is None:
        abort(400, "Send an image.")
    if img.shape[0] * img.shape[1] > MAX_CAMERA_PIXELS:
        abort(413, "The image is too large.")
    return jsonify(people=[
        {"box": [x1, y1, x2, y2], "confidence": round(conf, 2)}
        for x1, y1, x2, y2, conf in detect_people(img)
    ])


@app.errorhandler(413)
def too_large(error):
    limit = app.config["MAX_CONTENT_LENGTH"] // (1024 * 1024)
    return f"That upload is too large. The limit is {limit} MB.", 413


if __name__ == "__main__":
    app.run(
        host=os.environ.get("HOST", "127.0.0.1"),
        port=int(os.environ.get("PORT", "5000")),
        debug=os.environ.get("FLASK_DEBUG") == "1",
        threaded=True,
    )
