import html, io, ipaddress, re, socket, zipfile
from urllib.parse import urljoin, urlparse
import httpx
from bs4 import BeautifulSoup
from pypdf import PdfReader

MAX_BYTES = 10 * 1024 * 1024
YT_HOSTS = {"youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtu.be"}

def is_youtube(url: str) -> bool:
    return (urlparse(url).hostname or "").lower() in YT_HOSTS

def _require_public(url: str):
    p = urlparse(url)
    if p.scheme not in ("http", "https") or not p.hostname:
        raise ValueError("only http(s) links are supported")
    port = p.port or (443 if p.scheme == "https" else 80)
    try:
        infos = socket.getaddrinfo(p.hostname, port, proto=socket.IPPROTO_TCP)
    except socket.gaierror:
        raise ValueError("couldn't find that website")
    for info in infos:
        if not ipaddress.ip_address(info[4][0].split("%")[0]).is_global:
            raise ValueError("that address isn't allowed")

def fetch_url(url: str) -> tuple[str, bytes]:
    headers = {"User-Agent": "ZenithStudyBot/1.0"}
    try:
        with httpx.Client(timeout=15, follow_redirects=False, headers=headers) as client:
            for _ in range(4):                      # follow up to 3 redirects, re-checking each
                _require_public(url)
                with client.stream("GET", url) as r:
                    if r.is_redirect:
                        url = urljoin(url, r.headers.get("location", ""))
                        continue
                    if r.status_code >= 400:
                        raise ValueError(f"the site answered with an error ({r.status_code})")
                    data = b""
                    for chunk in r.iter_bytes():
                        data += chunk
                        if len(data) > MAX_BYTES:
                            raise ValueError("that file is bigger than 10 MB")
                    mime = r.headers.get("content-type", "").split(";")[0].strip().lower()
                    return mime, data
    except httpx.HTTPError:
        raise ValueError("couldn't open that link")
    raise ValueError("too many redirects")

def extract_text(name: str, mime: str, data: bytes) -> str:
    n = name.lower()
    if mime == "application/pdf" or n.endswith(".pdf"):
        try:
            reader = PdfReader(io.BytesIO(data))
            text = "\n".join((p.extract_text() or "") for p in reader.pages[:80])
        except Exception:
            raise ValueError("couldn't read that PDF (it may be damaged or password-protected)")
    elif n.endswith(".docx"):
        try:
            with zipfile.ZipFile(io.BytesIO(data)) as z:
                if z.getinfo("word/document.xml").file_size > 20 * 1024 * 1024:
                    raise ValueError("that Word file is too large")
                xml = z.read("word/document.xml").decode("utf-8", "ignore")
        except (zipfile.BadZipFile, KeyError):
            raise ValueError("couldn't read that Word file")
        text = html.unescape(re.sub(r"<[^>]+>", "", xml.replace("</w:p>", "\n")))
    elif "html" in mime:
        soup = BeautifulSoup(data.decode("utf-8", "ignore"), "html.parser")
        for t in soup(["script", "style", "nav", "footer", "header", "noscript"]):
            t.decompose()
        text = soup.get_text("\n", strip=True)
    elif mime.startswith("text/") or mime == "application/json" or n.endswith((".txt", ".md", ".csv")):
        text = data.decode("utf-8", "ignore")
    else:
        raise ValueError("I can read PDFs, Word (.docx), text files, web pages and images")
    text = re.sub(r"\n{3,}", "\n\n", text).strip()
    if len(text) < 50:
        raise ValueError("I couldn't find readable text in it (a scanned PDF? try sending it as images)")
    return text