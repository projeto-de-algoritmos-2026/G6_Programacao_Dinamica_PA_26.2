#!/usr/bin/env python3
"""Automated architecture, Three.js performance, GLB, and audio parity audit for SPRITEBREACH."""

import glob
import json
import os
import re
import struct
import subprocess
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../../.."))
errors = []
warnings = []


def check_pointlights():
    for path in glob.glob(os.path.join(ROOT, "client/src/**/*.ts"), recursive=True):
        rel = os.path.relpath(path, ROOT)
        if rel == "client/src/engine/GameEngine.ts":
            continue
        with open(path, encoding="utf-8") as f:
            for idx, line in enumerate(f, 1):
                if "new THREE.PointLight" in line:
                    errors.append(f"Dynamic PointLight forbidden outside GameEngine.ts: {rel}:{idx}")


def check_glb_materials():
    for path in sorted(glob.glob(os.path.join(ROOT, "client/public/models/*.glb"))):
        rel = os.path.relpath(path, ROOT)
        with open(path, "rb") as f:
            f.read(12)
            clen, _ = struct.unpack("<I4s", f.read(8))
            gltf = json.loads(f.read(clen).decode("utf-8"))
        exts = gltf.get("extensionsUsed", [])
        if "KHR_materials_pbrSpecularGlossiness" in exts:
            errors.append(f"Deprecated KHR_materials_pbrSpecularGlossiness in {rel}")
        for m in gltf.get("materials", []):
            if "KHR_materials_pbrSpecularGlossiness" in m.get("extensions", {}):
                errors.append(f"Deprecated specGloss material '{m.get('name')}' in {rel}")


def check_audio_and_radios():
    ae_path = os.path.join(ROOT, "client/src/engine/AudioEngine.ts")
    with open(ae_path, encoding="utf-8") as f:
        src = f.read()
    m = re.search(r"const ALL_SOUNDS(?::\s*SoundId\[\])?\s*=\s*\[(.*?)\]", src, re.S)
    if not m:
        errors.append("Could not parse ALL_SOUNDS in AudioEngine.ts")
        return
    ids = set(re.findall(r"'([^']+)'", m.group(1)))
    audio_dir = os.path.join(ROOT, "client/public/audio")
    files = {f[:-4] for f in os.listdir(audio_dir) if f.endswith(".mp3")}
    missing = sorted(ids - files)
    extra = sorted(files - ids)
    if missing:
        errors.append(f"Missing MP3 files for ALL_SOUNDS: {missing}")
    if extra:
        errors.append(f"Unused MP3 files not in ALL_SOUNDS: {extra}")

    # Verify every catalog radio track exists in ALL_SOUNDS
    cat_path = os.path.join(ROOT, "shared/src/items/catalog.ts")
    with open(cat_path, encoding="utf-8") as f:
        cat_src = f.read()
    radio_tracks = set(re.findall(r"radioTrack:\s*'([^']+)'", cat_src))
    for rt in sorted(radio_tracks):
        if rt not in ids:
            errors.append(f"Catalog radioTrack '{rt}' missing from ALL_SOUNDS")

    print(f"[OK] Audio parity: {len(ids)} sounds / {len(files)} mp3s / {len(radio_tracks)} radios")


def check_module_sizes():
    for path in sorted(glob.glob(os.path.join(ROOT, "{shared,server,client}/src/**/*.ts*"), recursive=True)):
        pass
    for sub in ("shared/src", "server/src", "client/src"):
        for root_dir, _, fnames in os.walk(os.path.join(ROOT, sub)):
            for fn in fnames:
                if not fn.endswith((".ts", ".tsx")):
                    continue
                full = os.path.join(root_dir, fn)
                with open(full, encoding="utf-8") as f:
                    n = sum(1 for _ in f)
                if n > 1400:
                    warnings.append(f"Large file ({n} lines): {os.path.relpath(full, ROOT)}")


def main():
    check_pointlights()
    check_glb_materials()
    check_audio_and_radios()
    check_module_sizes()

    if warnings:
        print("\nWARNINGS:")
        for w in warnings:
            print(f"  - {w}")

    if errors:
        print("\nAUDIT FAILED:")
        for e in errors:
            print(f"  [ERR] {e}")
        sys.exit(1)

    print("[OK] Zero dynamic PointLights outside GameEngine.ts")
    print("[OK] All GLB models use standard pbrMetallicRoughness")

    if "--full" in sys.argv:
        print("\nRunning full build + typecheck + test...")
        res = subprocess.run(
            "npm run build && npm run typecheck && npm test",
            shell=True,
            cwd=ROOT,
        )
        sys.exit(res.returncode)

    print("\nAUDIT PASSED!")


if __name__ == "__main__":
    main()
