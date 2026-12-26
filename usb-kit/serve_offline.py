"""serve_offline.py — Máy chủ tĩnh cho bản USB trên macOS/Linux (Python 3 có sẵn). Chống lỗi CORS khi mở từ file://.

Bài làm nằm trong bộ nhớ trình duyệt theo từng cổng, nên không tự ý đổi cổng: đang chạy sẵn → mở lại; cổng bị chương trình khác giữ → hỏi.
"""
import functools
import http.client
import http.server
import os
import socket
import socketserver
import sys
import urllib.request
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parent / "web"
# Có trong <title> của trang chủ — nhận ra ứng dụng này khi nó đang chạy sẵn
APP_MARK = "KHTN-Lab 3D"


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript",
        ".webmanifest": "application/manifest+json",
        ".glb": "model/gltf-binary",
    }

    def send_head(self):
        target = ROOT / self.path.split("?")[0].lstrip("/")
        if self.path in ("/", "") or not target.exists():
            self.path = "/index.html"
        return super().send_head()


class Server(socketserver.TCPServer):
    # Linux/macOS giữ cổng vài chục giây sau khi tắt → cho mở lại ngay, không báo nhầm "cổng đang bận".
    # Windows thì KHÔNG: ở đó tùy chọn này cho hai chương trình cùng giữ một cổng.
    allow_reuse_address = os.name != "nt"


def probe(port: int) -> str:
    """"app" = ứng dụng này đang chạy ở cổng đó, "busy" = chương trình khác đang giữ, "free" = trống."""
    try:
        socket.create_connection(("localhost", port), timeout=1).close()
    except OSError:
        return "free"
    try:
        with urllib.request.urlopen(f"http://localhost:{port}/", timeout=3) as res:
            return "app" if APP_MARK in res.read(20000).decode("utf-8", "replace") else "busy"
    except (OSError, http.client.HTTPException):
        return "busy"


def confirm_other_port(port: int) -> bool:
    print(f"""
*** CẢNH BÁO: cổng {port} đang bị một chương trình khác sử dụng. ***
Bài làm lưu trong trình duyệt gắn với địa chỉ http://localhost:{port}/.
Nếu chạy ở cổng khác, các bài đã lưu trước đây sẽ KHÔNG hiện ra (không mất, chỉ nằm ở địa chỉ cũ).
Nên: tắt chương trình đang dùng cổng {port} rồi chạy lại.""")
    try:
        return input("Gõ C rồi Enter để vẫn chạy ở cổng khác, hoặc chỉ Enter để thoát: ").strip().upper() == "C"
    except EOFError:
        return False


def main() -> None:
    for stream in (sys.stdout, sys.stderr):
        stream.reconfigure(encoding="utf-8", errors="replace")
    args = [a for a in sys.argv[1:] if a != "--no-browser"]
    show = webbrowser.open if len(args) == len(sys.argv) - 1 else (lambda _url: None)
    first = int(args[0]) if args else 8080
    for port in range(first, first + 20):
        url = f"http://localhost:{port}/"
        state = probe(port)
        if state == "app":
            print(f"KHTN-Lab 3D đã chạy sẵn tại {url} — mở lại trình duyệt.")
            show(url)
            return
        httpd = None
        if state == "free":
            try:
                httpd = Server(("127.0.0.1", port), functools.partial(Handler, directory=str(ROOT)))
            except OSError:
                pass
        if httpd is None:
            if port == first and not confirm_other_port(port):
                return
            continue
        print(f"KHTN-Lab 3D đang chạy offline tại {url} — nhấn Ctrl+C để tắt")
        show(url)
        with httpd:
            httpd.serve_forever()
        return
    print(f"Không mở được cổng {first}–{first + 19}.")


if __name__ == "__main__":
    main()
