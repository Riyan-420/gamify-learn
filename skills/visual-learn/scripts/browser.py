#!/usr/bin/env python3
"""Drive a headless Chrome, Chromium or Edge with the standard library only.

    with Page(1366, 768) as p:
        p.go("file:///.../game.html#q1/2")
        p.js("document.title")
        p.shot("out.png")

find() returns None when no browser is installed; callers decide whether that is an error.
"""
import base64
import json
import os
import shutil
import socket
import struct
import subprocess
import tempfile
import time
import urllib.request

PHONE_UA = ("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 "
            "(KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1")


def find():
    """Path of an installed Chromium-family browser, or None."""
    names = ("google-chrome", "chrome", "chromium", "chromium-browser", "msedge", "microsoft-edge")
    paths = [shutil.which(n) for n in names] + [
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    ]
    return next((p for p in paths if p and os.path.exists(p)), None)


def file_url(path):
    return "file:///" + os.path.abspath(path).replace("\\", "/").lstrip("/")


class _Socket:
    """The small part of RFC 6455 that the DevTools protocol needs: text messages to and from localhost."""

    def __init__(self, url, timeout=60):
        host, path = url[len("ws://"):].split("/", 1)
        name, port = host.rsplit(":", 1)
        self.s = socket.create_connection((name, int(port)), timeout=timeout)
        key = base64.b64encode(os.urandom(16)).decode()
        self.s.sendall((f"GET /{path} HTTP/1.1\r\nHost: {host}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
                        f"Sec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n").encode())
        head = b""
        while b"\r\n\r\n" not in head:
            chunk = self.s.recv(4096)
            if not chunk:
                raise ConnectionError("browser closed the connection")
            head += chunk
        if b" 101 " not in head.split(b"\r\n", 1)[0]:
            raise ConnectionError(head.split(b"\r\n", 1)[0].decode())
        self.buf = head.split(b"\r\n\r\n", 1)[1]

    def _read(self, n):
        while len(self.buf) < n:
            chunk = self.s.recv(65536)
            if not chunk:
                raise ConnectionError("browser closed the connection")
            self.buf += chunk
        out, self.buf = self.buf[:n], self.buf[n:]
        return out

    def send(self, text):
        data, mask = text.encode(), os.urandom(4)
        n = len(data)
        size = bytes([0x80 | n]) if n < 126 else b"\xfe" + struct.pack(">H", n) if n < 65536 else b"\xff" + struct.pack(">Q", n)
        key = (mask * (n // 4 + 1))[:n]
        body = (int.from_bytes(data, "big") ^ int.from_bytes(key, "big")).to_bytes(n, "big") if n else b""
        self.s.sendall(b"\x81" + size + mask + body)

    def recv(self):
        out = b""
        while True:
            a, b = self._read(2)
            n = b & 0x7F
            if n == 126:
                n = struct.unpack(">H", self._read(2))[0]
            elif n == 127:
                n = struct.unpack(">Q", self._read(8))[0]
            data, op = self._read(n), a & 0x0F
            if op == 8:
                raise ConnectionError("browser closed the connection")
            if op in (0, 1, 2):
                out += data
                if a & 0x80:
                    return out.decode("utf-8", "replace")

    def close(self):
        self.s.close()


class Page:
    def __init__(self, width=1366, height=768, mobile=False, scale=1, dark=None):
        self.exe = find()
        if not self.exe:
            raise RuntimeError("No Chrome, Chromium or Edge found")
        self.size = (width, height, mobile, scale)
        self.dark, self.n, self.errors = dark, 0, []

    def __enter__(self):
        self.prof = tempfile.mkdtemp(prefix="gl-")
        self.proc = subprocess.Popen(
            [self.exe, "--headless=new", "--disable-gpu", "--no-sandbox", "--no-first-run", "--hide-scrollbars",
             "--allow-file-access-from-files", "--remote-allow-origins=*", f"--user-data-dir={self.prof}",
             "--remote-debugging-port=0", "about:blank"],
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        try:
            self._connect()
        except Exception:
            self.__exit__()
            raise
        return self

    def _connect(self):
        port_file, end = os.path.join(self.prof, "DevToolsActivePort"), time.time() + 30
        while True:
            try:
                port = open(port_file).read().split()[0]
                tabs = json.load(urllib.request.urlopen(f"http://127.0.0.1:{port}/json", timeout=5))
                tab = next(t for t in tabs if t["type"] == "page")
                break
            except (OSError, IndexError, StopIteration, ValueError):
                if time.time() > end:
                    raise RuntimeError("the browser did not start")
                time.sleep(0.1)
        self.ws = _Socket(tab["webSocketDebuggerUrl"])
        self.cmd("Page.enable")
        self.cmd("Runtime.enable")
        self.resize(*self.size)
        if self.dark is not None:
            self.scheme(self.dark)

    def __exit__(self, *_):
        try:
            self.ws.close()
        except Exception:
            pass
        self.proc.kill()
        self.proc.wait()
        for _ in range(20):      # Windows releases the profile files a moment after the process ends
            shutil.rmtree(self.prof, ignore_errors=True)
            if not os.path.exists(self.prof):
                break
            time.sleep(0.1)

    def cmd(self, method, **params):
        self.n += 1
        me = self.n
        self.ws.send(json.dumps({"id": me, "method": method, "params": params}))
        while True:
            r = json.loads(self.ws.recv())
            if r.get("method") == "Runtime.exceptionThrown":
                d = r["params"]["exceptionDetails"]
                self.errors.append(d.get("exception", {}).get("description") or d.get("text", "error"))
            elif r.get("id") == me:
                if "error" in r:
                    raise RuntimeError(f"{method}: {r['error'].get('message')}")
                return r.get("result", {})

    def js(self, expr):
        """Value of a JavaScript expression (promises are awaited). Raises on an exception."""
        r = self.cmd("Runtime.evaluate", expression=expr, returnByValue=True, awaitPromise=True)
        if "exceptionDetails" in r:
            d = r["exceptionDetails"]
            raise RuntimeError(d.get("exception", {}).get("description") or d.get("text"))
        return r.get("result", {}).get("value")

    def resize(self, width, height, mobile=False, scale=1):
        self.size = (width, height, mobile, scale)
        self.cmd("Emulation.setDeviceMetricsOverride", width=width, height=height, deviceScaleFactor=scale, mobile=mobile)
        self.cmd("Emulation.setTouchEmulationEnabled", enabled=mobile, maxTouchPoints=5 if mobile else 1)
        if mobile:
            self.cmd("Emulation.setUserAgentOverride", userAgent=PHONE_UA)

    def scheme(self, dark):
        """What the operating system asks for (prefers-color-scheme)."""
        self.cmd("Emulation.setEmulatedMedia", features=[{"name": "prefers-color-scheme", "value": "dark" if dark else "light"}])

    def go(self, url, settle=0.0):
        """Open a URL from scratch (a change of hash alone would not restart a game) and wait for load and fonts."""
        self.cmd("Page.navigate", url="about:blank")
        self.cmd("Page.navigate", url=url)
        end = time.time() + 30
        while time.time() < end:
            try:
                if self.js("location.href!=='about:blank'&&document.readyState==='complete'"):
                    break
            except RuntimeError:
                pass
            time.sleep(0.02)
        self.js("document.fonts.ready.then(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1)))))")
        if settle:
            time.sleep(settle)

    def shot(self, path, full=False, clip=None):
        args = {"format": "png"}
        if full:
            w, h = self.js("[document.documentElement.clientWidth,document.documentElement.scrollHeight]")
            args.update(captureBeyondViewport=True, clip={"x": 0, "y": 0, "width": w, "height": h, "scale": 1})
        if clip:
            args.update(captureBeyondViewport=True, clip=dict(zip(("x", "y", "width", "height"), clip), scale=1))
        os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
        with open(path, "wb") as f:
            f.write(base64.b64decode(self.cmd("Page.captureScreenshot", **args)["data"]))
        return path
