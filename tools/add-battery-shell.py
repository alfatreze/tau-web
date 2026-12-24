#!/usr/bin/env python3
"""Compatibility entry point for the current partial rear battery shell.

The authoritative generator is build-battery-shell-geometry.mjs. Keeping this
old command as a wrapper prevents an older full-height/incorrect battery panel
from being reinstalled by accident.
"""
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[1]
subprocess.run(
    ['node', str(ROOT / 'tools/build-battery-shell-geometry.mjs')],
    cwd=ROOT,
    check=True,
)
