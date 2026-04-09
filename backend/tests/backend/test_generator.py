import os
import sys

# Add backend to path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '..'))

from services.generator import GeneratorService, translate_mode

def test_mode_translation():
    assert translate_mode("text-to-video") == "text2video"
    assert translate_mode("all-around") == "all_ref"
    assert translate_mode("image-to-video") == "image2video_first"
    assert translate_mode("first-last-frame") == "image2video_first_last"
    assert translate_mode("image-reference") == "image2video_ref"

def test_build_content_text2video():
    svc = GeneratorService(api_key="test", model_id="test")
    content = svc._build_content("text2video", "a sunset", [], [], [])
    assert len(content) == 1
    assert content[0]["type"] == "text"
    assert content[0]["text"] == "a sunset"

def test_build_content_image2video():
    svc = GeneratorService(api_key="test", model_id="test")
    content = svc._build_content("image2video_first", "a video", ["https://example.com/image.jpg"], [], [])
    assert len(content) == 2
    assert content[0]["type"] == "text"
    assert content[1]["type"] == "image_url"

def test_build_content_all_ref():
    svc = GeneratorService(api_key="test", model_id="test")
    content = svc._build_content(
        "all_ref",
        "a video with references",
        ["https://example.com/img1.jpg"],
        ["https://example.com/vid1.mp4"],
        ["https://example.com/audio1.mp3"]
    )
    assert len(content) == 4  # text + image + video + audio
