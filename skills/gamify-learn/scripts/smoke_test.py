#!/usr/bin/env python3
"""Headless self-test: renders every screen of a built game and reports exceptions.

usage: python smoke_test.py game.html
Needs Chrome, Chromium or Edge. Exit code 1 on failure, 2 if no browser was found.
"""
import sys

import visual  # noqa: F401  (makes browser importable)
import browser


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    if not browser.find():
        print("No Chrome/Chromium/Edge found; open the HTML with ?selftest in a browser and read the last line of the page.")
        sys.exit(2)
    with browser.Page(1366, 768) as p:
        p.go(browser.file_url(sys.argv[1]) + "?selftest")
        msg = p.js("(document.getElementById('selftest')||{}).textContent||''")
        if not msg:
            msg = "FAIL: the page stopped before the self-test. " + " | ".join(p.errors[:3])
    print(msg)
    sys.exit(0 if msg.startswith("OK") else 1)


if __name__ == "__main__":
    main()
