import io
import re
import sys
from pathlib import Path

import cv2
import numpy as np
import pytest

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

import YOLO_Video  # noqa: E402
import flaskapp  # noqa: E402


@pytest.fixture
def client(tmp_path):
    flaskapp.app.config.update(TESTING=True, UPLOAD_FOLDER=str(tmp_path / "uploads"))
    return flaskapp.app.test_client()


@pytest.fixture
def clip(tmp_path):
    path = tmp_path / "clip.avi"
    out = cv2.VideoWriter(str(path), cv2.VideoWriter_fourcc(*"MJPG"), 10, (320, 240))
    for _ in range(3):
        out.write(np.zeros((240, 320, 3), np.uint8))
    out.release()
    return path


def token(client, page="/FrontPage"):
    return re.search(r'name="csrf-token" content="([^"]+)"', client.get(page).text).group(1)


def upload(client, data, name):
    return client.post("/FrontPage", data={"csrf_token": token(client), "file": (io.BytesIO(data), name)})


def test_pages_open(client):
    for page in ("/", "/home", "/FrontPage", "/webcam"):
        assert client.get(page).status_code == 200


def test_video_without_upload_is_refused(client):
    assert client.get("/video").status_code == 404


def test_stream_stops_at_the_end_of_the_video(client, clip):
    assert upload(client, clip.read_bytes(), "clip.avi").status_code == 200
    assert client.get("/video").data.count(b"--frame") == 3


def test_other_file_types_are_refused(client):
    assert "Use a video file" in upload(client, b"hello", "notes.txt").text


def test_broken_video_is_refused_and_deleted(client):
    assert "could not be read" in upload(client, b"not a video", "x.mp4").text
    assert not list(Path(flaskapp.app.config["UPLOAD_FOLDER"]).iterdir())


def test_upload_needs_csrf_token(client, clip):
    assert client.post("/FrontPage", data={"file": (io.BytesIO(clip.read_bytes()), "c.avi")}).status_code == 400


def test_new_upload_replaces_the_old_one(client, clip):
    upload(client, clip.read_bytes(), "a.avi")
    upload(client, clip.read_bytes(), "b.avi")
    assert len(list(Path(flaskapp.app.config["UPLOAD_FOLDER"]).iterdir())) == 1


def test_detect_finds_people_in_a_photo(client):
    response = client.post("/detect", data=(ROOT / "bus.jpg").read_bytes(),
                           headers={"X-CSRFToken": token(client, "/webcam"), "Content-Type": "image/jpeg"})
    assert response.status_code == 200
    assert len(response.json["people"]) == 3


def test_detect_refuses_other_data(client):
    headers = {"X-CSRFToken": token(client, "/webcam")}
    assert client.post("/detect", data=b"nope", headers=headers).status_code == 400
    assert client.post("/detect", headers=headers).status_code == 400


def test_missing_weights_are_explained(monkeypatch, tmp_path):
    monkeypatch.setattr(YOLO_Video, "WEIGHTS", tmp_path / "none.pt")
    with pytest.raises(FileNotFoundError, match="Download yolov8n.pt"):
        YOLO_Video.load_model.__wrapped__()
