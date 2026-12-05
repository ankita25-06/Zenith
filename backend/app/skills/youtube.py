import re
from youtube_transcript_api import YouTubeTranscriptApi

def extract_video_id(url: str) -> str:
    m = re.search(r"(?:v=|youtu\.be/|shorts/|embed/)([A-Za-z0-9_-]{11})", url)
    if not m:
        raise ValueError("Not a valid YouTube link")
    return m.group(1)

def get_transcript(url: str) -> tuple[str, str]:
    vid = extract_video_id(url)
    snippets = YouTubeTranscriptApi().fetch(vid)
    return vid, " ".join(s.text for s in snippets)