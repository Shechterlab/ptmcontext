"""Round 51f: the Undo toast sits over the page; only its button takes clicks, so a control under it still works."""

from __future__ import annotations

import re
from pathlib import Path

KIT = Path(__file__).resolve().parents[1] / 'ptmcontext' / 'web' / 'assets' / 'kit.css'


def _rule(css: str, selector: str) -> str:
    m = re.search(r'(?m)^' + re.escape(selector) + r' \{([^}]*)\}', css)
    assert m, selector
    return m.group(1)


def test_toast_lets_clicks_through_except_its_button():
    css = KIT.read_text()
    assert 'pointer-events: none' in _rule(css, '.toast')
    assert 'pointer-events: auto' in _rule(css, '.toast .btn')
