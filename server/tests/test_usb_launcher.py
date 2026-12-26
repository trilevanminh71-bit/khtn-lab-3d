"""F2 — bản USB: cổng 8080 đang chạy chính ứng dụng này → chỉ mở lại; chương trình khác giữ cổng → cảnh báo trước khi đổi cổng."""
import http.server
import random
import shutil
import socket
import subprocess
import sys
import threading
import time
import urllib.request
from pathlib import Path

import pytest

KIT = Path(__file__).resolve().parents[2] / "usb-kit"
POWERSHELL = shutil.which("powershell")


@pytest.fixture
def usb(tmp_path):  # type: ignore[no-untyped-def]
    for name in ("serve-offline.ps1", "serve_offline.py"):
        shutil.copy(KIT / name, tmp_path / name)
    (tmp_path / "web").mkdir()
    (tmp_path / "web" / "index.html").write_text("<title>KHTN-Lab 3D — thử</title>", encoding="utf-8")
    return tmp_path


def command(kind: str, usb: Path, port: int) -> list[str]:
    if kind == "py":
        return [sys.executable, "-u", str(usb / "serve_offline.py"), str(port), "--no-browser"]
    return [POWERSHELL or "powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", str(usb / "serve-offline.ps1"), "-Port", str(port), "-NoBrowser"]


def free_port() -> int:
    """Cổng trống p mà p + 1 cũng trống. Tránh dải cổng tạm của hệ điều hành: thăm dò liên tục ở đó có thể tự nối vào chính mình."""
    while True:
        p = random.randrange(20000, 30000)
        with socket.socket() as a, socket.socket() as b:
            try:
                a.bind(("127.0.0.1", p))
                b.bind(("127.0.0.1", p + 1))
            except OSError:
                continue
            return p


def body(port: int, wait: float = 20) -> str:
    end = time.time() + wait
    while True:
        try:
            with urllib.request.urlopen(f"http://localhost:{port}/", timeout=3) as r:
                return r.read().decode("utf-8")
        except OSError:
            if time.time() > end:
                raise
            time.sleep(0.2)


def launch(cmd: list[str], answer: str = "") -> subprocess.CompletedProcess:
    return subprocess.run(cmd, input=answer.encode(), stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=40)


KINDS = ["py", pytest.param("ps1", marks=pytest.mark.skipif(sys.platform != "win32" or POWERSHELL is None, reason="chỉ có trên Windows"))]


@pytest.mark.parametrize("kind", KINDS)
def test_second_launch_reuses_the_running_app(kind, usb):
    port = free_port()
    first = subprocess.Popen(command(kind, usb, port), stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL)
    try:
        assert "KHTN-Lab 3D" in body(port)
        second = launch(command(kind, usb, port))
        assert second.returncode == 0
        assert f"http://localhost:{port}/".encode() in second.stdout
        with pytest.raises(OSError):
            body(port + 1, wait=0)
    finally:
        first.kill()
        first.wait()


@pytest.fixture
def stranger():  # type: ignore[no-untyped-def]
    """Một chương trình khác đang giữ cổng."""

    class Other(http.server.BaseHTTPRequestHandler):
        def do_GET(self):  # type: ignore[no-untyped-def]
            self.send_response(404)
            self.end_headers()
            self.wfile.write(b"other program")

        def log_message(self, *args):  # type: ignore[no-untyped-def]
            pass

    port = free_port()
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", port), Other)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    yield port
    srv.shutdown()
    srv.server_close()


@pytest.mark.parametrize("kind", KINDS)
def test_busy_port_warns_and_stops_unless_confirmed(kind, usb, stranger):
    r = launch(command(kind, usb, stranger), "\n")
    text = r.stdout.decode("utf-8", "replace").upper()
    assert str(stranger) in text and ("CẢNH BÁO" in text or "CANH BAO" in text)
    with pytest.raises(OSError):
        body(stranger + 1, wait=0)


@pytest.mark.parametrize("kind", KINDS)
def test_busy_port_uses_the_next_one_after_confirmation(kind, usb, stranger):
    p = subprocess.Popen(command(kind, usb, stranger), stdin=subprocess.PIPE, stdout=subprocess.DEVNULL)
    try:
        p.stdin.write(b"C\n")
        p.stdin.flush()
        assert "KHTN-Lab 3D" in body(stranger + 1)
    finally:
        p.kill()
        p.wait()
