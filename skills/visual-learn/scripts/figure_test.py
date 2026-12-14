#!/usr/bin/env python3
"""Self-test of the figure compiler. usage: python figure_test.py   (needs Chrome or Edge for the drawing checks)"""
import copy, os, tempfile

import check, figure

HERE = os.path.dirname(os.path.abspath(__file__))
chip, cycle = (figure.load(os.path.join(HERE, "..", "examples", f)) for f in ("chip.json", "cycle.json"))


def problems(spec):
    with tempfile.TemporaryDirectory() as d:
        path = os.path.join(d, "f.html")
        with open(path, "w", encoding="utf-8") as f:
            f.write(figure.page(spec, figure.render(spec)))
        return check.check_figure(path, spec)


def refused(spec, words):
    try:
        figure.render(spec)
    except figure.SpecError as e:
        return words in str(e)
    return False


def change(spec, **kw):
    return {**copy.deepcopy(spec), **kw}


for spec in (chip, cycle):
    assert problems(spec) == [], problems(spec)
long = change(cycle, parts=[{"id": f"s{i}", "name": f"Step {i}", "does": "a longer sentence about it"} for i in range(9)], joins=[[f"s{i}", f"s{i + 1}"] for i in range(8)] + [["s0", "s4"]])
assert problems(long) == [], problems(long)                                      # nine boxes and a skipping arrow
assert figure.ranks(["a", "b", "c"], [("a", "b", ""), ("b", "c", ""), ("c", "a", "")]) == ({"a": 0, "b": 1, "c": 2}, {("c", "a")})
square = lambda i, x: {"id": i, "name": i, "at": [x + 20, 50], "draw": f'<rect x="{x}" y="30" width="40" height="40" class="f-a"/>'}
two = {"kind": "parts", "alt": "x", "source": "x", "size": [300, 120], "parts": [square("a", 20), square("b", 60)], "joins": [["a", "b"]]}
assert problems(two) == [], problems(two)
two["parts"][1] = square("b", 160)
assert any("a does not touch b" in p for p in problems(two))                      # a gap between joined parts is caught
assert refused(change(chip, source=""), "source")
assert refused(change(cycle, joins=[["fetch", "nowhere"]]), "no part 'nowhere'")
assert refused(change(two, parts=[{"id": "a", "name": "a", "at": [1, 1]}, square("b", 60)]), "visible from the start")
assert refused(change(two, parts=[dict(square("a", 1), draw='<path fill="#123456"/>'), square("b", 60)]), "fixed colour")
assert refused(change(two, parts=[dict(square(f"p{i}", 10), does="many words that need room " * 3) for i in range(14)], joins=[]), "too many labels")
assert "does the work" not in figure.render(change(chip, level="some"))
print("figure_test: OK")
