#!/usr/bin/env python3
"""
Download, convert, and PS1-optimize all 30 Sketchfab horror monster models for SPRITEBREACH.

Usage:
  1) With a free Sketchfab API token (https://sketchfab.com/settings/password):
       SKETCHFAB_TOKEN="<your_token>" python3 scripts/download-sketchfab-models.py
     or:
       python3 scripts/download-sketchfab-models.py --token "<your_token>"

  2) From manually downloaded Sketchfab .glb / .zip archives placed in a folder:
       python3 scripts/download-sketchfab-models.py --local-dir ~/Downloads/backrooms_models

Features:
  - Downloads GLB (or glTF zip and packs it cleanly into a single binary .glb).
  - Strips deprecated KHR_materials_pbrSpecularGlossiness and converts to pbrMetallicRoughness.
  - Downscales embedded textures larger than 256px to PS1 resolution (256px max side) using Pillow.
  - Outputs client/public/models/monster_<entity_kind>.glb and updates client/public/models/manifest.json.
"""

from __future__ import annotations

import argparse
import glob
import io
import json
import os
import re
import struct
import sys
import tempfile
import time
import urllib.error
import urllib.request
import zipfile
from typing import Any

from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
MODELS_DIR = os.path.join(ROOT, "client", "public", "models")
MANIFEST_PATH = os.path.join(MODELS_DIR, "manifest.json")

BASE_HARDCODED_MODELS = {
    "player",
    "player_swat",
    "backpack",
    "monster_bacteria",
    "monster_boiled",
    "monster_crawler",
    "monster_kunekune",
    "monster_locust",
    "monster_mannequin",
    "monster_partygoer",
    "prop_almond",
    "prop_battery",
    "weapon_pistol",
    "weapon_smg",
    "weapon_shotgun",
    "weapon_rifle",
}

SKETCHFAB_MODELS: dict[str, tuple[str, str]] = {
    "skin_stealer": ("68d78f780d67410ead0b62fe6d069b33", "The Backrooms - Skin Stealer w/ animations"),
    "clump": ("54baba4c732646bc978be29eab9e89cf", "Hand Monster"),
    "drowned_husk": ("6b87499104e54ec1a480a495613d349f", "The last of us - Bloater"),
    "false_hydra": ("51a60b164e874bf891597d9c6c1941af", "Hydra"),
    "wretch": ("17c2ba216007436ba2bc254b8092d91c", "wretch"),
    "hound": ("f09f8115579e444285b7f5fc77414462", "My attempt at a Backrooms Hound"),
    "party_host": ("6357bbc094d54cf5ba150ef2951b3750", "Living Flesh Blob - Free Organic Horror Asset"),
    "cartoon_cat": ("e380681ba2ee4019bbc0fec30515c233", "Cartoon Cat V2 Rig"),
    "bridge_worm": ("b48fcd2992fc490c8a78b22a98a5b72c", "The Bridge Worm"),
    "vita_mimic": ("287b018ab2794b6b829f7641ad965079", "elder mimic v6 (vita carnis)"),
    "animation_head": ("27b8f73e5c1743a9a3c103dd18d63b57", "Clay man"),
    "siren_head": ("15447fc6f3ff402d9df10091beee4850", "Siren Head"),
    "kitty_stalker": ("5b3ada3e034f472cb4ec4624ab5d75a6", "Kitty level 974 [Backrooms]"),
    "porcelain_spider": ("505176300a3b49edafef4844d925f933", "Spider Doll"),
    "stitched_plush": ("f68da8dd0aa748aa87041178316aa4fd", "Creepy pink Teddy Bear"),
    "hollow_faceling": ("76ff872b6d12402ba6d363c6d16f64c7", "Backrooms Faceling PS1/PSX style"),
    "alternate_stalker": ("c666ad0d90794449b0e12b694811255a", "Intruder and Alternate - Mandela Catalogue"),
    "malo_entity": ("122d624f0b4f45a9940be63283ea76a2", "Mal0 (SCP-1471)"),
    "teke_teke": ("378e30373eea400fb29cf68ac12fcd67", "Classic Zombie Torso | Half-Life 2"),
    "duller": ("84d9383ca8dc4bdbbeba87dae49ccecb", "Backrooms entity 6 duller"),
    "scp_939": ("1b99ae814fad47ebb558076e8b5beb49", "SCP-939"),
    "the_rake": ("92898b04b24e4315b0673fcfe307f64e", "The Rake"),
    "scp_610": ("795f6432ebcb4c39a2aa5039752be92a", "Zombie Mutant"),
    "road_stalker": ("2af61f70112548eb948c51b24c053dde", "Country Road Creature Rig"),
    "deathmoth_queen": ("6101e3e3991545d6a8cce026fb2a51b2", "DeathMoth (Backrooms)"),
    "tiny_leviathan": ("8d5a1774dc31400b93c939cfffb550db", "el gran maja ( FREE )"),
    "ningen": ("08f920bc4cee43ccbb7ac60de98e2620", "ningen"),
    "abyssal_angler": ("3085eefe0bb348d89902cd51e7e91f05", "Weird deepsea anglerfish"),
    "scp_3199": ("9171520a448d463d95f1e9bae0ed7be1", "SCP: Unity | SCP-3199"),
    "wendigo": ("28dea1b1f0eb4e348ab8a8afeae1b5ab", "Wendigo"),
}


def pad4(data: bytes, fill: bytes = b"\x00") -> bytes:
    rem = len(data) % 4
    if rem:
        return data + fill * (4 - rem)
    return data


def read_glb(raw: bytes) -> tuple[dict[str, Any], bytes]:
    magic, version, _total_len = struct.unpack("<III", raw[:12])
    if magic != 0x46546C67 or version != 2:
        raise ValueError("Invalid GLB 2.0 header")
    offset = 12
    gltf_json: dict[str, Any] = {}
    bin_blob = b""
    while offset < len(raw):
        clen, ctype = struct.unpack("<I4s", raw[offset : offset + 8])
        offset += 8
        cdata = raw[offset : offset + clen]
        offset += clen
        if ctype == b"JSON":
            gltf_json = json.loads(cdata.decode("utf-8"))
        elif ctype == b"BIN\x00":
            bin_blob = cdata
    return gltf_json, bin_blob


def write_glb(gltf_json: dict[str, Any], bin_blob: bytes) -> bytes:
    json_bytes = pad4(json.dumps(gltf_json, separators=(",", ":")).encode("utf-8"), b" ")
    bin_bytes = pad4(bin_blob, b"\x00")
    total_len = 12 + 8 + len(json_bytes) + (8 + len(bin_bytes) if bin_bytes else 0)
    out = bytearray()
    out += struct.pack("<III", 0x46546C67, 2, total_len)
    out += struct.pack("<I4s", len(json_bytes), b"JSON")
    out += json_bytes
    if bin_bytes:
        out += struct.pack("<I4s", len(bin_bytes), b"BIN\x00")
        out += bin_bytes
    return bytes(out)


def downscale_image_bytes(img_bytes: bytes, mime: str, max_dim: int = 256) -> tuple[bytes, str]:
    try:
        im = Image.open(io.BytesIO(img_bytes))
        has_alpha = im.mode in ("RGBA", "LA") or ("transparency" in im.info)
        w, h = im.size
        if w <= max_dim and h <= max_dim and mime in ("image/png", "image/jpeg"):
            return img_bytes, mime
        if w > max_dim or h > max_dim:
            scale = min(max_dim / float(w), max_dim / float(h))
            nw = max(16, int(round(w * scale)))
            nh = max(16, int(round(h * scale)))
            im = im.resize((nw, nh), Image.Resampling.BILINEAR)
        buf = io.BytesIO()
        if has_alpha:
            im.convert("RGBA").save(buf, format="PNG", optimize=True)
            return buf.getvalue(), "image/png"
        im.convert("RGB").save(buf, format="JPEG", quality=82)
        return buf.getvalue(), "image/jpeg"
    except Exception:
        return img_bytes, mime


def convert_spec_gloss_to_metallic(gltf: dict[str, Any]) -> None:
    for key in ("extensionsUsed", "extensionsRequired"):
        if key in gltf and isinstance(gltf[key], list):
            gltf[key] = [e for e in gltf[key] if e != "KHR_materials_pbrSpecularGlossiness"]
            if not gltf[key]:
                del gltf[key]

    for mat in gltf.get("materials", []):
        exts = mat.get("extensions")
        if not isinstance(exts, dict):
            continue
        sg = exts.pop("KHR_materials_pbrSpecularGlossiness", None)
        if sg is not None:
            pbr = mat.setdefault("pbrMetallicRoughness", {})
            if "diffuseTexture" in sg and "baseColorTexture" not in pbr:
                pbr["baseColorTexture"] = sg["diffuseTexture"]
            if "diffuseFactor" in sg and "baseColorFactor" not in pbr:
                pbr["baseColorFactor"] = sg["diffuseFactor"]
            pbr.setdefault("metallicFactor", 0.06)
            pbr.setdefault("roughnessFactor", 0.9)
        if not exts:
            mat.pop("extensions", None)


def sanitize_and_optimize_glb(gltf: dict[str, Any], bin_blob: bytes, max_tex_dim: int = 256) -> bytes:
    convert_spec_gloss_to_metallic(gltf)

    images = gltf.get("images", [])
    buffer_views = gltf.get("bufferViews", [])
    img_view_indices = {img["bufferView"] for img in images if "bufferView" in img}

    if images and buffer_views:
        new_chunks: list[bytes] = []
        cursor = 0
        view_map: dict[int, tuple[int, int]] = {}

        # Copy non-image buffer views verbatim first
        for idx, bv in enumerate(buffer_views):
            if idx in img_view_indices:
                continue
            buf_idx = bv.get("buffer", 0)
            if buf_idx != 0:
                continue
            off = bv.get("byteOffset", 0)
            length = bv["byteLength"]
            slice_bytes = bin_blob[off : off + length]
            padded = pad4(slice_bytes)
            bv["byteOffset"] = cursor
            bv["byteLength"] = len(slice_bytes)
            new_chunks.append(padded)
            view_map[idx] = (cursor, len(slice_bytes))
            cursor += len(padded)

        # Downscale image buffer views and append at end of binary chunk
        for img in images:
            if "bufferView" not in img:
                continue
            bv_idx = img["bufferView"]
            bv = buffer_views[bv_idx]
            off = bv.get("byteOffset", 0)
            length = bv["byteLength"]
            raw_img = bin_blob[off : off + length]
            mime = img.get("mimeType", "image/png")
            new_img, new_mime = downscale_image_bytes(raw_img, mime, max_dim=max_tex_dim)
            img["mimeType"] = new_mime
            padded = pad4(new_img)
            bv["buffer"] = 0
            bv["byteOffset"] = cursor
            bv["byteLength"] = len(new_img)
            new_chunks.append(padded)
            cursor += len(padded)

        new_bin = b"".join(new_chunks)
        if gltf.get("buffers"):
            gltf["buffers"][0]["byteLength"] = len(new_bin)
        return write_glb(gltf, new_bin)

    return write_glb(gltf, bin_blob)


def pack_gltf_zip_to_glb(zip_path: str, max_tex_dim: int = 256) -> bytes:
    with zipfile.ZipFile(zip_path, "r") as zf:
        names = zf.namelist()
        gltf_candidates = [n for n in names if n.lower().endswith(".gltf")]
        glb_candidates = [n for n in names if n.lower().endswith(".glb")]

        if glb_candidates:
            raw_glb = zf.read(glb_candidates[0])
            gltf_json, bin_blob = read_glb(raw_glb)
            return sanitize_and_optimize_glb(gltf_json, bin_blob, max_tex_dim=max_tex_dim)

        if not gltf_candidates:
            raise ValueError(f"No .gltf or .glb found in archive {zip_path}")

        gltf_name = gltf_candidates[0]
        base_dir = os.path.dirname(gltf_name)
        gltf_json = json.loads(zf.read(gltf_name).decode("utf-8"))

        def read_rel(uri: str) -> bytes:
            clean = urllib.request.url2pathname(uri)
            joined = os.path.normpath(os.path.join(base_dir, clean)).replace("\\", "/")
            if joined in names:
                return zf.read(joined)
            for n in names:
                if n.endswith("/" + clean) or n == clean:
                    return zf.read(n)
            raise FileNotFoundError(f"Referenced asset '{uri}' missing from zip")

        raw_buffers = [read_rel(b["uri"]) if "uri" in b else b"" for b in gltf_json.get("buffers", [])]
        bin_blob = bytearray()
        buf_offsets: list[int] = []
        for rb in raw_buffers:
            buf_offsets.append(len(bin_blob))
            bin_blob += pad4(rb)

        for bv in gltf_json.get("bufferViews", []):
            b_idx = bv.get("buffer", 0)
            bv["buffer"] = 0
            bv["byteOffset"] = buf_offsets[b_idx] + bv.get("byteOffset", 0)

        gltf_json["buffers"] = [{"byteLength": len(bin_blob)}]

        # Embed external images into binary chunk
        buffer_views = gltf_json.setdefault("bufferViews", [])
        for img in gltf_json.get("images", []):
            if "uri" in img and not img["uri"].startswith("data:"):
                img_bytes = read_rel(img["uri"])
                ext = os.path.splitext(img["uri"])[1].lower()
                mime = "image/jpeg" if ext in (".jpg", ".jpeg") else "image/png"
                del img["uri"]
                img["mimeType"] = mime
                bv_idx = len(buffer_views)
                buffer_views.append(
                    {"buffer": 0, "byteOffset": len(bin_blob), "byteLength": len(img_bytes)}
                )
                bin_blob += pad4(img_bytes)
                img["bufferView"] = bv_idx

        gltf_json["buffers"] = [{"byteLength": len(bin_blob)}]
        return sanitize_and_optimize_glb(gltf_json, bytes(bin_blob), max_tex_dim=max_tex_dim)


def process_raw_file_to_glb(src_path: str, out_path: str, max_tex_dim: int = 256) -> None:
    low = src_path.lower()
    if low.endswith(".glb"):
        with open(src_path, "rb") as f:
            gltf_json, bin_blob = read_glb(f.read())
        out_bytes = sanitize_and_optimize_glb(gltf_json, bin_blob, max_tex_dim=max_tex_dim)
    elif low.endswith(".zip"):
        out_bytes = pack_gltf_zip_to_glb(src_path, max_tex_dim=max_tex_dim)
    else:
        raise ValueError(f"Unsupported file format: {src_path}")

    with open(out_path, "wb") as f:
        f.write(out_bytes)


def download_from_sketchfab(
    uid: str, kind: str, token: str, max_tex_dim: int = 256, max_retries: int = 4
) -> str:
    api_url = f"https://api.sketchfab.com/v3/models/{uid}/download"
    info = None
    for attempt in range(max_retries + 1):
        req = urllib.request.Request(
            api_url,
            headers={
                "Authorization": f"Token {token}",
                "User-Agent": "SpriteBreach-Downloader/1.0",
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=25) as resp:
                info = json.load(resp)
            break
        except urllib.error.HTTPError as e:
            if e.code == 429 and attempt < max_retries:
                retry_after = e.headers.get("Retry-After")
                wait_s = int(retry_after) + 1 if retry_after and retry_after.isdigit() else 15 * (attempt + 1)
                print(f"[429] {kind:18s}: rate-limited, waiting {wait_s}s (retry {attempt + 1}/{max_retries})...", flush=True)
                time.sleep(wait_s)
                continue
            raise
    if info is None:
        raise RuntimeError(f"Failed to fetch download info for {uid}")

    glb_info = info.get("glb")
    gltf_info = info.get("gltf")
    out_path = os.path.join(MODELS_DIR, f"monster_{kind}.glb")

    with tempfile.TemporaryDirectory() as tmpdir:
        if glb_info and glb_info.get("url"):
            tmp_file = os.path.join(tmpdir, f"{kind}.glb")
            urllib.request.urlretrieve(glb_info["url"], tmp_file)
            process_raw_file_to_glb(tmp_file, out_path, max_tex_dim=max_tex_dim)
        elif gltf_info and gltf_info.get("url"):
            tmp_file = os.path.join(tmpdir, f"{kind}.zip")
            urllib.request.urlretrieve(gltf_info["url"], tmp_file)
            process_raw_file_to_glb(tmp_file, out_path, max_tex_dim=max_tex_dim)
        else:
            raise RuntimeError(f"No downloadable GLB/glTF link returned for UID {uid}")
    return out_path


def rebuild_manifest() -> list[str]:
    extra: list[str] = []
    for path in sorted(glob.glob(os.path.join(MODELS_DIR, "monster_*.glb"))):
        key = os.path.splitext(os.path.basename(path))[0]
        if key not in BASE_HARDCODED_MODELS:
            extra.append(key)
    with open(MANIFEST_PATH, "w", encoding="utf-8") as f:
        json.dump({"models": extra}, f, indent=2)
        f.write("\n")
    return extra


def main() -> None:
    parser = argparse.ArgumentParser(description="Download & PS1-optimize 30 Sketchfab Backrooms monster GLBs.")
    parser.add_argument("--token", default=os.environ.get("SKETCHFAB_TOKEN", ""), help="Sketchfab API Token")
    parser.add_argument("--local-dir", default="", help="Import local .glb/.zip files matched by entity kind or UID")
    parser.add_argument("--only", nargs="*", help="Subset of EntityKind names to process")
    parser.add_argument("--missing", action="store_true", help="Skip models that already exist in client/public/models/")
    parser.add_argument("--delay", type=float, default=3.5, help="Seconds to pause between Sketchfab API calls (default: 3.5)")
    parser.add_argument("--max-tex", type=int, default=256, help="Max embedded texture dimension (default: 256)")
    parser.add_argument("--list", action="store_true", help="List all 30 curated Sketchfab models and exit")
    args = parser.parse_args()

    if args.list:
        for kind, (uid, title) in SKETCHFAB_MODELS.items():
            print(f"{kind:20s} | {uid} | https://sketchfab.com/3d-models/{uid} | {title}")
        return

    os.makedirs(MODELS_DIR, exist_ok=True)
    targets = {k: v for k, v in SKETCHFAB_MODELS.items() if not args.only or k in args.only}
    if args.missing:
        targets = {
            k: v
            for k, v in targets.items()
            if not os.path.exists(os.path.join(MODELS_DIR, f"monster_{k}.glb"))
        }

    if not args.local_dir and not args.token:
        print(
            "Error: Provide --token <SKETCHFAB_TOKEN> (or SKETCHFAB_TOKEN env var) or --local-dir <folder>.\n"
            "Get your free token at https://sketchfab.com/settings/password",
            file=sys.stderr,
        )
        manifest = rebuild_manifest()
        print(f"Updated manifest.json with {len(manifest)} extra GLB models.")
        sys.exit(2)

    ok_count = 0
    total_targets = len(targets)
    for idx, (kind, (uid, title)) in enumerate(targets.items(), 1):
        out_path = os.path.join(MODELS_DIR, f"monster_{kind}.glb")
        try:
            if args.local_dir:
                candidates = []
                for pat in (
                    f"{kind}.glb",
                    f"monster_{kind}.glb",
                    f"{kind}.zip",
                    f"*{uid}*.zip",
                    f"*{uid}*.glb",
                ):
                    candidates.extend(glob.glob(os.path.join(args.local_dir, pat)))
                if not candidates:
                    print(f"[SKIP] {kind}: no matching file in {args.local_dir}")
                    continue
                process_raw_file_to_glb(candidates[0], out_path, max_tex_dim=args.max_tex)
            else:
                download_from_sketchfab(uid, kind, args.token, max_tex_dim=args.max_tex)
            size_kb = os.path.getsize(out_path) // 1024
            print(f"[OK] ({idx}/{total_targets}) {kind:18s} <- {title} ({size_kb} KB)", flush=True)
            ok_count += 1
            if not args.local_dir and idx < total_targets and args.delay > 0:
                time.sleep(args.delay)
        except urllib.error.HTTPError as e:
            print(f"[ERR] {kind:18s} ({uid}): HTTP {e.code} {e.reason}", file=sys.stderr, flush=True)
        except Exception as e:
            print(f"[ERR] {kind:18s} ({uid}): {e}", file=sys.stderr, flush=True)

    manifest = rebuild_manifest()
    print(f"\nDone: {ok_count}/{len(targets)} models processed. manifest.json lists {len(manifest)} extra GLBs.")


if __name__ == "__main__":
    main()
