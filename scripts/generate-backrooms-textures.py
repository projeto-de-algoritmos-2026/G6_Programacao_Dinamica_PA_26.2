#!/usr/bin/env python3
"""
SPRITEBREACH — Authentic PS1 Backrooms Seamless Texture Generator
Generates all 38 environment textures across all 14 canonical Backrooms zones:
- 100% mathematically periodic (toroidal) noise, Worley cells, and FFT Gaussian blur
- Heightmap-to-normal pseudo-PBR diffuse + specular + cavity AO baking
- Pixel-perfect centered architectural grids, windows, and ceiling fixtures
- Supersampled at 512x512 -> crisp 256x256 JPG (quality=95, subsampling=0)
- Built-in seam continuity and ceiling-centroid verification
"""

from __future__ import annotations

import math
import os
from typing import Callable, Tuple

import numpy as np
from PIL import Image, ImageDraw

S = 512  # Supersampled working resolution
OUT_SIZE = 256  # Final authentic PS1 texture resolution
OUT_DIR = os.path.join(os.path.dirname(__file__), "..", "client", "public", "textures")


# =============================================================================
# Core Periodic (Toroidal) Math, Noise, Blur & Pseudo-PBR Shading Primitives
# =============================================================================

def clamp01(a: np.ndarray) -> np.ndarray:
    return np.clip(a, 0.0, 1.0)


def hex_rgb(h: int) -> np.ndarray:
    return np.array([((h >> 16) & 255) / 255.0, ((h >> 8) & 255) / 255.0, (h & 255) / 255.0], dtype=np.float32)


def make_canvas(color_hex: int, size: int = S) -> np.ndarray:
    c = hex_rgb(color_hex)
    return np.broadcast_to(c, (size, size, 3)).copy()


def lerp_rgb(a: np.ndarray, b: np.ndarray, t: np.ndarray | float) -> np.ndarray:
    if isinstance(t, np.ndarray) and t.ndim == 2:
        t = t[..., None]
    return a * (1.0 - t) + b * t


def smoothstep(edge0: float, edge1: float, x: np.ndarray) -> np.ndarray:
    t = clamp01((x - edge0) / max(1e-6, edge1 - edge0))
    return t * t * (3.0 - 2.0 * t)


def quintic(t: np.ndarray) -> np.ndarray:
    return t * t * t * (t * (t * 6.0 - 15.0) + 10.0)


def periodic_value_noise(size: int, px: int, py: int, seed: int) -> np.ndarray:
    """Mathematically exact toroidal 2D value noise with quintic interpolation."""
    rng = np.random.default_rng(seed)
    grid = rng.random((py, px), dtype=np.float32)

    xs = np.linspace(0.0, px, size, endpoint=False, dtype=np.float32)
    ys = np.linspace(0.0, py, size, endpoint=False, dtype=np.float32)
    x0 = np.floor(xs).astype(np.int32)
    y0 = np.floor(ys).astype(np.int32)
    x1 = (x0 + 1) % px
    y1 = (y0 + 1) % py
    tx = quintic(xs - x0)[None, :]
    ty = quintic(ys - y0)[:, None]

    v00 = grid[y0[:, None], x0[None, :]]
    v10 = grid[y0[:, None], x1[None, :]]
    v01 = grid[y1[:, None], x0[None, :]]
    v11 = grid[y1[:, None], x1[None, :]]

    nx0 = v00 * (1.0 - tx) + v10 * tx
    nx1 = v01 * (1.0 - tx) + v11 * tx
    return nx0 * (1.0 - ty) + nx1 * ty


def periodic_fbm(
    size: int,
    base_px: int,
    base_py: int,
    octaves: int = 5,
    persistence: float = 0.5,
    seed: int = 1,
) -> np.ndarray:
    """100% periodic multi-octave fBm normalized to [0, 1]."""
    acc = np.zeros((size, size), dtype=np.float32)
    amp = 1.0
    norm = 0.0
    px, py = base_px, base_py
    for o in range(octaves):
        if px >= size or py >= size:
            break
        acc += amp * periodic_value_noise(size, px, py, seed + o * 997)
        norm += amp
        amp *= persistence
        px *= 2
        py *= 2
    return acc / max(1e-6, norm)


def periodic_worley(size: int, cx: int, cy: int, seed: int = 1) -> Tuple[np.ndarray, np.ndarray]:
    """100% toroidal Worley cellular noise returning (F1, F2 - F1) normalized."""
    rng = np.random.default_rng(seed)
    pts_x = (np.arange(cx)[None, :] + rng.random((cy, cx))).astype(np.float32)
    pts_y = (np.arange(cy)[:, None] + rng.random((cy, cx))).astype(np.float32)

    gx = np.linspace(0.0, cx, size, endpoint=False, dtype=np.float32)[None, :]
    gy = np.linspace(0.0, cy, size, endpoint=False, dtype=np.float32)[:, None]
    cell_x = np.floor(gx).astype(np.int32)
    cell_y = np.floor(gy).astype(np.int32)

    f1 = np.full((size, size), 1e6, dtype=np.float32)
    f2 = np.full((size, size), 1e6, dtype=np.float32)

    for dy in (-1, 0, 1):
        ny = (cell_y + dy) % cy
        for dx in (-1, 0, 1):
            nx = (cell_x + dx) % cx
            px = pts_x[ny, nx]
            py = pts_y[ny, nx]
            # Shortest toroidal delta
            ddx = gx - px
            ddx -= np.round(ddx / cx) * cx
            ddy = gy - py
            ddy -= np.round(ddy / cy) * cy
            d = np.sqrt(ddx * ddx + ddy * ddy)
            mask1 = d < f1
            f2 = np.where(mask1, f1, np.minimum(f2, d))
            f1 = np.where(mask1, d, f1)

    return clamp01(f1), clamp01(f2 - f1)


def periodic_blur(arr: np.ndarray, sigma: float) -> np.ndarray:
    """Zero-seam toroidal Gaussian blur via 2D FFT."""
    if sigma <= 0.05:
        return arr.copy()
    h, w = arr.shape[:2]
    fy = np.fft.fftfreq(h).astype(np.float32)
    fx = np.fft.rfftfreq(w).astype(np.float32)
    kernel = np.exp(-2.0 * (math.pi ** 2) * (sigma ** 2) * (fy[:, None] ** 2 + fx[None, :] ** 2))
    if arr.ndim == 2:
        return np.fft.irfft2(np.fft.rfft2(arr) * kernel, s=(h, w)).astype(np.float32)
    out = np.empty_like(arr, dtype=np.float32)
    for c in range(arr.shape[2]):
        out[..., c] = np.fft.irfft2(np.fft.rfft2(arr[..., c]) * kernel, s=(h, w)).astype(np.float32)
    return out


def shade_heightmap(
    albedo: np.ndarray,
    height: np.ndarray,
    light_dir: Tuple[float, float, float] = (-0.35, -0.55, 0.76),
    strength: float = 3.2,
    spec_strength: float = 0.08,
    shininess: float = 20.0,
    ao_strength: float = 0.25,
    ao_radius: float = 5.0,
) -> np.ndarray:
    """Bake directional normal shading, subtle specular highlight & cavity AO into diffuse RGB."""
    dx = (np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)) * 0.5
    dy = (np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)) * 0.5

    nx = -dx * strength
    ny = -dy * strength
    nz = np.ones_like(height)
    inv_len = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz)
    nx *= inv_len
    ny *= inv_len
    nz *= inv_len

    lx, ly, lz = light_dir
    l_len = math.sqrt(lx * lx + ly * ly + lz * lz)
    lx, ly, lz = lx / l_len, ly / l_len, lz / l_len

    ndotl = clamp01(nx * lx + ny * ly + nz * lz)
    # Ambient + directional diffuse balanced around ~1.0 so overall brightness stays faithful
    diff = 0.72 + 0.36 * ndotl

    # Cavity AO from height relative to local average
    if ao_strength > 0.0:
        local_avg = periodic_blur(height, ao_radius)
        cavity = clamp01(0.5 + (height - local_avg) * 2.4)
        ao = (1.0 - ao_strength) + ao_strength * cavity
    else:
        ao = 1.0

    # Blinn-Phong specular with view vector (0, 0, 1)
    hx, hy, hz = lx, ly, lz + 1.0
    h_len = math.sqrt(hx * hx + hy * hy + hz * hz)
    ndoth = clamp01((nx * hx + ny * hy + nz * hz) / h_len)
    spec = (ndoth ** shininess) * spec_strength

    out = albedo * (diff * ao)[..., None] + spec[..., None]
    return clamp01(out)


def carpet_height(size: int, seed: int, freq_x: int = 32, freq_y: int = 32, rib: float = 0.22) -> np.ndarray:
    """Periodic tufted loop-pile commercial carpet heightmap (non-aliasing, zero waffle moire)."""
    fine = periodic_fbm(size, freq_x, freq_y, octaves=3, persistence=0.56, seed=seed)
    broad = periodic_fbm(size, 4, 4, octaves=3, persistence=0.5, seed=seed + 51)
    # Anisotropic tufted pile streaks (gentle directional weave without 2-axis sine checkerboard)
    tuft_x = periodic_fbm(size, 64, 16, octaves=2, persistence=0.5, seed=seed + 83)
    return clamp01(0.48 * fine + 0.24 * broad + (0.28 * rib / 0.22) * tuft_x)


def wood_grain(size: int, seed: int, vertical: bool = True, rings: float = 18.0) -> np.ndarray:
    """100% periodic wood grain pattern in [0, 1]."""
    px, py = (16, 4) if vertical else (4, 16)
    warp = periodic_fbm(size, px, py, octaves=4, persistence=0.55, seed=seed)
    pores = periodic_fbm(size, px * 4, py * 2, octaves=2, persistence=0.5, seed=seed + 33)
    coord = (
        np.linspace(0, rings, size, endpoint=False, dtype=np.float32)[None, :]
        if vertical
        else np.linspace(0, rings, size, endpoint=False, dtype=np.float32)[:, None]
    )
    val = 0.5 + 0.5 * np.sin((coord + warp * 2.6) * 2.0 * math.pi)
    val = np.power(val, 0.75) * 0.72 + pores * 0.28
    return clamp01(val)


def add_film_grain(img: np.ndarray, amount: float, seed: int) -> np.ndarray:
    """Subtle low-amplitude periodic micro-grain so surfaces feel tactile, not plastic."""
    g = periodic_value_noise(img.shape[0], 128, 128, seed) - 0.5
    return clamp01(img + g[..., None] * amount)


def tile_grid_mask(
    size: int,
    nx: int,
    ny: int,
    grout_px: float = 3.0,
    offset_x: float = 0.0,
    offset_y: float = 0.0,
) -> Tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    """
    Returns (grout_mask [0..1 where 1=tile interior, 0=grout], bevel_height [0..1], tile_ix, tile_iy).
    Supports fractional tile offsets (e.g. offset_y=0.5) so rectangular centered fixtures align flush with T-bars!
    """
    xs = ((np.arange(size, dtype=np.float32) + 0.5) / size * nx + offset_x) % nx
    ys = ((np.arange(size, dtype=np.float32) + 0.5) / size * ny + offset_y) % ny
    fx = xs - np.floor(xs)
    fy = ys - np.floor(ys)
    ix = np.floor(xs).astype(np.int32)
    iy = np.floor(ys).astype(np.int32)

    dx = np.minimum(fx, 1.0 - fx) * (size / nx)
    dy = np.minimum(fy, 1.0 - fy) * (size / ny)
    d_edge = np.minimum(dx[None, :], dy[:, None])

    half_g = grout_px * 0.5
    interior = smoothstep(half_g - 0.7, half_g + 1.0, d_edge)
    bevel = smoothstep(half_g, half_g + 4.5, d_edge)
    return interior, bevel, np.broadcast_to(ix[None, :], (size, size)), np.broadcast_to(iy[:, None], (size, size))


def drop_ceiling_base(
    tile_hex: int,
    tbar_hex: int,
    grid_n: int,
    seed: int,
    stipple_amp: float = 0.09,
    stain_hex: int | None = None,
    stain_amp: float = 0.0,
    offset_y: float = 0.0,
) -> Tuple[np.ndarray, np.ndarray]:
    """Build a crisp, perfectly centered suspended acoustic drop-ceiling base."""
    interior, bevel, ix, iy = tile_grid_mask(S, grid_n, grid_n, grout_px=6.0, offset_y=offset_y)
    rng = np.random.default_rng(seed)
    tile_tint = rng.uniform(-0.022, 0.022, (grid_n, grid_n)).astype(np.float32)
    per_tile = tile_tint[iy, ix]

    # Mineral fiber pin-hole stippling (medium frequency so NearestFilter stays clean)
    stipple = periodic_fbm(S, 32, 32, octaves=3, persistence=0.58, seed=seed + 11)
    pores = smoothstep(0.66, 0.78, periodic_value_noise(S, 64, 64, seed + 29))

    base = make_canvas(tile_hex)
    base = base * (1.0 + per_tile[..., None] + (stipple - 0.5)[..., None] * stipple_amp)
    base = base * (1.0 - pores[..., None] * 0.07)

    if stain_hex is not None and stain_amp > 0.0:
        stain_n = smoothstep(0.54, 0.82, periodic_fbm(S, 3, 3, octaves=4, persistence=0.55, seed=seed + 77))
        base = lerp_rgb(base, make_canvas(stain_hex), stain_n * stain_amp)

    tbar = make_canvas(tbar_hex)
    # T-bar sits slightly raised/beveled around recessed acoustic tiles
    rgb = lerp_rgb(tbar, base, interior)
    height = 0.75 * (1.0 - interior) + (0.45 + 0.15 * bevel + 0.06 * stipple - 0.08 * pores) * interior
    return clamp01(rgb), height


def add_centered_troffer(
    rgb: np.ndarray,
    height: np.ndarray,
    x0: int,
    y0: int,
    x1: int,
    y1: int,
    glow_hex: int,
    frame_hex: int,
    bloom_radius: float = 22.0,
    bloom_strength: float = 0.32,
    louver_bars: int = 0,
    prismatic: bool = True,
) -> Tuple[np.ndarray, np.ndarray]:
    """Draws a PIXEL-PERFECT CENTERED recessed ceiling light panel with soft toroidal bloom."""
    yy, xx = np.mgrid[0:S, 0:S]
    in_outer = (xx >= x0) & (xx < x1) & (yy >= y0) & (yy < y1)
    pad = 8
    in_glass = (xx >= x0 + pad) & (xx < x1 - pad) & (yy >= y0 + pad) & (yy < y1 - pad)

    frame_col = hex_rgb(frame_hex)
    glow_col = hex_rgb(glow_hex)

    # Soft vignette inside diffuser so tube center is brightest
    cx = 0.5 * (x0 + x1)
    cy = 0.5 * (y0 + y1)
    hw = max(1.0, 0.5 * (x1 - x0 - 2 * pad))
    hh = max(1.0, 0.5 * (y1 - y0 - 2 * pad))
    nx = (xx - cx) / hw
    ny = (yy - cy) / hh
    tube = clamp01(1.0 - 0.22 * (nx * nx) - 0.28 * (ny * ny))
    # Subtle dual fluorescent tube brightness ribs along X
    tube *= 0.92 + 0.08 * np.cos(ny * math.pi * 2.0)

    if prismatic:
        # Subtle acrylic prismatic diffuser pattern
        prism = 0.97 + 0.03 * (np.sin(xx * 0.75) * np.sin(yy * 0.75))
        tube *= prism

    glass_rgb = clamp01(glow_col[None, None, :] * (0.85 + 0.25 * tube[..., None]))

    # Optional louver bars (e.g., corporate office / hospital fixture)
    if louver_bars > 0:
        bar_mask = np.zeros((S, S), dtype=bool)
        for i in range(1, louver_bars + 1):
            by = int(round(y0 + pad + (y1 - y0 - 2 * pad) * i / (louver_bars + 1)))
            bar_mask |= (np.abs(yy - by) <= 2) & in_glass
        glass_rgb[bar_mask] = frame_col * 0.85

    out = rgb.copy()
    h_out = height.copy()
    out[in_outer] = frame_col
    h_out[in_outer] = 0.85
    out[in_glass] = glass_rgb[in_glass]
    h_out[in_glass] = 0.65

    # Soft toroidal bloom onto surrounding ceiling tiles
    light_mask = in_glass.astype(np.float32)
    bloom = periodic_blur(light_mask, bloom_radius)
    bloom = clamp01(bloom * bloom_strength) * (1.0 - light_mask)
    out = clamp01(out + glow_col[None, None, :] * bloom[..., None])
    return out, h_out


def draw_pil_periodic(
    draw_fn: Callable[[ImageDraw.ImageDraw, int, int], None],
    size: int = S,
    bg_rgba: Tuple[int, int, int, int] = (0, 0, 0, 0),
) -> np.ndarray:
    """Helper to draw crisp vector motifs with automatic 3x3 wrap for 100% seamless tiling."""
    im = Image.new("RGBA", (size, size), bg_rgba)
    dr = ImageDraw.Draw(im)
    for oy in (-size, 0, size):
        for ox in (-size, 0, size):
            draw_fn(dr, ox, oy)
    return np.asarray(im, dtype=np.float32) / 255.0


def apply_baseboard_and_crown(
    rgb: np.ndarray,
    height: np.ndarray,
    base_frac: float = 0.055,
    base_hex: int = 0x6b5a34,
    crown_frac: float = 0.0,
    crown_hex: int = 0x4a4028,
    floor_damp: float = 0.16,
    ceil_ao: float = 0.14,
) -> Tuple[np.ndarray, np.ndarray]:
    """
    Applies a realistic bottom baseboard (at y -> S, v=0) + damp floor AO + top ceiling shadow/crown (at y -> 0, v=1).
    Horizontally 100% periodic!
    """
    yy = np.linspace(0.0, 1.0, S, dtype=np.float32)[:, None]  # 0=top (ceiling), 1=bottom (floor)
    out = rgb.copy()
    h = height.copy()

    # Subtle top ceiling ambient occlusion
    if ceil_ao > 0.0:
        top_ao = 1.0 - ceil_ao * (1.0 - smoothstep(0.0, 0.08, yy))
        out *= top_ao[..., None]

    # Subtle bottom moisture/floor shadow gradient (horizontally periodic variation)
    if floor_damp > 0.0:
        damp_var = 0.7 + 0.6 * periodic_fbm(S, 4, 2, octaves=3, seed=901)
        damp = floor_damp * smoothstep(0.74, 0.96, yy) * damp_var
        out *= (1.0 - damp)[..., None]

    # Bottom baseboard (y from 1-base_frac to 1.0)
    if base_frac > 0.0:
        by0 = 1.0 - base_frac
        in_base = yy >= by0
        grain = wood_grain(S, seed=701, vertical=False, rings=10.0)
        b_col = hex_rgb(base_hex)[None, None, :] * (0.86 + 0.24 * grain[..., None])
        # Molding highlight along top lip of baseboard
        lip = np.exp(-(((yy - (by0 + 0.008)) / 0.006) ** 2))
        b_col = clamp01(b_col + 0.12 * lip[..., None])
        # Floor contact shadow at bottom 1%
        b_col *= (0.72 + 0.28 * (1.0 - smoothstep(0.985, 1.0, yy)))[..., None]
        # Drop shadow cast onto wall just above baseboard? No, shadow under lip + subtle AO above
        above_ao = 1.0 - 0.12 * np.exp(-(((yy - (by0 - 0.008)) / 0.01) ** 2))
        out *= above_ao[..., None]
        out = np.where(in_base[..., None], b_col, out)
        h = np.where(in_base, 0.78 + 0.12 * lip, h)

    # Optional top crown molding (y from 0 to crown_frac)
    if crown_frac > 0.0:
        in_crown = yy <= crown_frac
        grain = wood_grain(S, seed=709, vertical=False, rings=8.0)
        c_col = hex_rgb(crown_hex)[None, None, :] * (0.88 + 0.20 * grain[..., None])
        lip = np.exp(-(((yy - (crown_frac - 0.007)) / 0.005) ** 2))
        c_col = clamp01(c_col + 0.10 * lip[..., None])
        under_ao = 1.0 - 0.22 * np.exp(-(((yy - (crown_frac + 0.012)) / 0.014) ** 2))
        out *= under_ao[..., None]
        out = np.where(in_crown[..., None], c_col, out)
        h = np.where(in_crown, 0.80 + 0.10 * lip, h)

    return clamp01(out), h


# =============================================================================
# Zone 0: Level 0 — "The Lobby" (Iconic Mono-Yellow Arrow Wallpaper & Damp Carpet)
# =============================================================================

def gen_level0_wall() -> np.ndarray:
    """Iconic original Backrooms mono-yellow chevron/arrow-stripe wallpaper + oak baseboard."""
    base = make_canvas(0xd1bd62)
    # Aged yellowing & subtle water-damage mottling (horizontally periodic)
    mottle = periodic_fbm(S, 4, 4, octaves=4, persistence=0.55, seed=101)
    paper = periodic_fbm(S, 32, 32, octaves=3, persistence=0.5, seed=102)
    rgb = base * (0.92 + 0.13 * mottle[..., None] + (paper - 0.5)[..., None] * 0.05)

    # Iconic Backrooms vertical striped arrow/chevron & dotted floral wallpaper motif!
    # 8 exact repeating columns across 512px (64px per repeat -> 100% periodic X)
    pat_im = Image.new("L", (S, S), 0)
    dr = ImageDraw.Draw(pat_im)
    col_w = 64
    row_h = 64
    for col in range(S // col_w):
        cx = col * col_w + col_w // 2
        # Crisp alternating vertical bands + dotted pinstripe lines framing each column
        dr.line([(col * col_w + 4, 0), (col * col_w + 4, S)], fill=145, width=3)
        dr.line([(col * col_w + col_w - 5, 0), (col * col_w + col_w - 5, S)], fill=145, width=3)
        for y in range(4, S, 8):
            dr.rectangle([cx - 2, y - 1, cx + 2, y + 1], fill=170)
        # Bold unmistakable Level 0 repeating arrow/chevron + diamond motifs
        for row in range(S // row_h):
            cy = row * row_h + row_h // 2
            pts_up = [
                (cx, cy - 23), (cx - 19, cy - 2), (cx - 12, cy - 2),
                (cx, cy - 15), (cx + 12, cy - 2), (cx + 19, cy - 2),
            ]
            dr.polygon(pts_up, fill=245)
            dr.polygon([(cx, cy + 1), (cx - 10, cy + 11), (cx, cy + 21), (cx + 10, cy + 11)], fill=215)
            dr.polygon([(cx, cy + 6), (cx - 4, cy + 11), (cx, cy + 16), (cx + 4, cy + 11)], fill=60)
            for dx in (-17, 17):
                dr.ellipse([cx + dx - 3, cy + 8, cx + dx + 3, cy + 14], fill=190)

    pat = np.asarray(pat_im, dtype=np.float32) / 255.0
    pat = periodic_blur(pat, 0.5)
    # Distinct ochre-mustard wallpaper ink (clearly legible in PS1 resolution!)
    ink_col = hex_rgb(0x947e2d)
    rgb = lerp_rgb(rgb, ink_col[None, None, :], pat * 0.68)

    # Subtle vertical wallpaper panel join seams (2 strips per 4m cell -> x=0 and x=256)
    xs = np.arange(S, dtype=np.float32)
    seam = np.exp(-((np.minimum(xs % 256, 256 - (xs % 256)) / 1.4) ** 2))[None, :]
    rgb *= (1.0 - 0.14 * seam)[..., None]

    height = 0.5 + 0.08 * paper + 0.08 * pat - 0.12 * seam
    rgb, height = apply_baseboard_and_crown(
        rgb, height, base_frac=0.052, base_hex=0x786232, floor_damp=0.22, ceil_ao=0.14
    )
    rgb = shade_heightmap(rgb, height, strength=2.6, spec_strength=0.03, ao_strength=0.22)
    return add_film_grain(rgb, 0.022, 109)


def gen_level0_floor() -> np.ndarray:
    """Iconic moist mustard-tan low-pile commercial Backrooms carpet (organic subtle dampness)."""
    h = carpet_height(S, seed=111, freq_x=32, freq_y=32, rib=0.20)
    damp = periodic_fbm(S, 3, 3, octaves=4, persistence=0.55, seed=112)
    dry_col = hex_rgb(0xa89450)
    wet_col = hex_rgb(0x847239)
    rgb = lerp_rgb(dry_col[None, None, :], wet_col[None, None, :], smoothstep(0.36, 0.78, damp))
    tuft = periodic_fbm(S, 48, 48, octaves=2, seed=113)
    rgb = rgb * (0.93 + 0.14 * tuft[..., None])
    rgb = shade_heightmap(rgb, h, strength=2.0, spec_strength=0.02, ao_strength=0.16)
    return add_film_grain(rgb, 0.022, 114)


def gen_level0_ceiling() -> np.ndarray:
    """Classic 4x4 yellow-stained acoustic drop-ceiling with FLUSH-ALIGNED PIXEL-PERFECT CENTERED fluorescent panel."""
    # offset_y=0.5 puts T-bar horizontal lines at y=64, 192, 320, 448 so the 2x1 troffer (y=192..320) sits 100% flush!
    rgb, h = drop_ceiling_base(
        tile_hex=0xc9be8a, tbar_hex=0x7d7656, grid_n=4, seed=121,
        stipple_amp=0.11, stain_hex=0x9a894c, stain_amp=0.22, offset_y=0.5,
    )
    rgb, h = add_centered_troffer(
        rgb, h, x0=128, y0=192, x1=384, y1=320,
        glow_hex=0xfff7cc, frame_hex=0x6f684e, bloom_radius=26.0, bloom_strength=0.34, prismatic=True,
    )
    rgb = shade_heightmap(rgb, h, strength=2.5, spec_strength=0.04, ao_strength=0.24)
    return add_film_grain(rgb, 0.02, 122)


# =============================================================================
# Zone 1: Level 1 — "Habitable Zone" (Damp Concrete Warehouse / Parking Garage)
# =============================================================================

def gen_level1_wall() -> np.ndarray:
    """100% X&Y periodic poured concrete warehouse wall with board-form grain, tie-holes & damp streaks."""
    interior, bevel, ix, iy = tile_grid_mask(S, 2, 2, grout_px=3.5)
    rng = np.random.default_rng(201)
    slab_var = rng.uniform(-0.035, 0.035, (2, 2)).astype(np.float32)[iy, ix]

    macro = periodic_fbm(S, 4, 4, octaves=5, persistence=0.56, seed=202)
    grit = periodic_fbm(S, 32, 32, octaves=3, persistence=0.55, seed=203)
    # Subtle horizontal poured-concrete board-form striations
    boards = periodic_fbm(S, 4, 24, octaves=2, persistence=0.5, seed=206)
    # Subtle vertical water seepage streaks (periodic in X & Y)
    streaks = periodic_fbm(S, 16, 2, octaves=4, persistence=0.55, seed=204)
    streaks = smoothstep(0.56, 0.84, streaks)

    dry = hex_rgb(0x808588)
    damp = hex_rgb(0x4e5458)
    grout = hex_rgb(0x4a4f53)
    rgb = lerp_rgb(dry[None, None, :], damp[None, None, :], clamp01(0.32 * macro + 0.50 * streaks))
    rgb *= (1.0 + slab_var[..., None] + (grit - 0.5)[..., None] * 0.12 + (boards - 0.5)[..., None] * 0.06)
    rgb = lerp_rgb(grout[None, None, :], rgb, interior)

    # Recessed concrete form-tie dimples symmetrically placed on each slab
    yy, xx = np.mgrid[0:S, 0:S]
    tie_mask = np.zeros((S, S), dtype=np.float32)
    for ty in (64, 192, 320, 448):
        for tx in (64, 192, 320, 448):
            d = np.sqrt((xx - tx) ** 2 + (yy - ty) ** 2)
            tie_mask = np.maximum(tie_mask, 1.0 - smoothstep(4.0, 7.5, d))
    rgb *= (1.0 - 0.36 * tie_mask)[..., None]

    height = (0.40 + 0.24 * bevel + 0.16 * grit + 0.10 * boards + 0.10 * macro) * interior - 0.22 * tie_mask
    rgb = shade_heightmap(rgb, height, strength=3.0, spec_strength=0.04, ao_strength=0.24)
    return add_film_grain(rgb, 0.022, 205)


def gen_level1_floor() -> np.ndarray:
    """Damp industrial concrete warehouse floor with 2x2 expansion joints & subtle moisture puddles."""
    interior, bevel, ix, iy = tile_grid_mask(S, 2, 2, grout_px=4.0)
    macro = periodic_fbm(S, 4, 4, octaves=5, persistence=0.55, seed=211)
    grit = periodic_fbm(S, 32, 32, octaves=3, persistence=0.55, seed=212)
    puddle = smoothstep(0.58, 0.78, periodic_fbm(S, 3, 3, octaves=4, persistence=0.55, seed=213))

    base = hex_rgb(0x63686c)
    wet = hex_rgb(0x3c4247)
    joint = hex_rgb(0x2f3336)
    rgb = lerp_rgb(base[None, None, :], wet[None, None, :], clamp01(0.25 * macro + 0.65 * puddle))
    rgb *= (0.93 + 0.14 * grit[..., None])
    rgb = lerp_rgb(joint[None, None, :], rgb, interior)

    height = (0.50 + 0.20 * bevel + 0.14 * grit * (1.0 - 0.7 * puddle)) * interior
    rgb = shade_heightmap(rgb, height, strength=2.6, spec_strength=0.08, shininess=28.0, ao_strength=0.24)
    # Subtle sheen on damp puddles
    rgb = clamp01(rgb + puddle[..., None] * 0.03)
    return add_film_grain(rgb, 0.022, 214)


def gen_level1_ceiling() -> np.ndarray:
    """Concrete ribbed warehouse ceiling with PIXEL-PERFECT CENTERED industrial fluorescent tube fixture."""
    macro = periodic_fbm(S, 4, 4, octaves=4, persistence=0.55, seed=221)
    grit = periodic_fbm(S, 32, 32, octaves=3, persistence=0.5, seed=222)
    base = hex_rgb(0x6c7073)[None, None, :] * (0.88 + 0.22 * macro[..., None] + (grit - 0.5)[..., None] * 0.10)

    # Symmetric concrete structural ceiling beams framing the cell (centered at borders x=0, y=0)
    interior, bevel, _, _ = tile_grid_mask(S, 1, 1, grout_px=44.0)
    beam_col = hex_rgb(0x55595d)[None, None, :] * (0.90 + 0.18 * grit[..., None])
    rgb = lerp_rgb(beam_col, base, interior)
    h = 0.82 * (1.0 - interior) + (0.42 + 0.14 * bevel + 0.10 * grit) * interior

    # Centered cool-white industrial shop light fixture (x: 112..400, y: 224..288 -> dead center 256,256!)
    rgb, h = add_centered_troffer(
        rgb, h, x0=112, y0=224, x1=400, y1=288,
        glow_hex=0xe6f2f8, frame_hex=0x3c434a, bloom_radius=24.0, bloom_strength=0.28, prismatic=False,
    )
    rgb = shade_heightmap(rgb, h, strength=3.0, spec_strength=0.05, ao_strength=0.28)
    return add_film_grain(rgb, 0.022, 223)


# =============================================================================
# Zone 2: Level 974 — "Kitty's House" (Iconic Cute Pastel Pink Bedroom Aesthetic)
# =============================================================================

def gen_level974_wall() -> np.ndarray:
    """Iconic pastel baby-pink bedroom wallpaper with delicate cute star/stripe print & clean white wainscoting."""
    yy = np.linspace(0.0, 1.0, S, dtype=np.float32)[:, None]
    plaster = periodic_fbm(S, 24, 24, octaves=3, persistence=0.5, seed=301)

    # Upper pastel pink wallpaper with subtle vertical blush-lavender stripes + cute tiny pastel stars
    xs = np.arange(S, dtype=np.float32)[None, :]
    stripe = smoothstep(0.45, 0.55, 0.5 + 0.5 * np.cos(xs / S * 2.0 * math.pi * 8.0))
    pink_a = hex_rgb(0xf4c7db)
    pink_b = hex_rgb(0xeab5cf)
    rgb = lerp_rgb(pink_a[None, None, :], pink_b[None, None, :], stripe)
    rgb = rgb * (0.96 + 0.07 * plaster[..., None])

    # Delicate centered pastel stars on the upper wallpaper (8 cols x 5 rows)
    star_im = Image.new("L", (S, S), 0)
    dr = ImageDraw.Draw(star_im)
    for row in range(5):
        cy = int((row + 0.5) * 68) + 18
        if cy > int(S * 0.65):
            continue
        for col in range(8):
            cx = col * 64 + (32 if row % 2 == 0 else 0)
            for ox in (0, S):
                px = cx + ox
                if -20 <= px <= S + 20:
                    # Crisp 4-point cute twinkle star
                    pts = [
                        (px, cy - 9), (px + 2, cy - 2), (px + 9, cy), (px + 2, cy + 2),
                        (px, cy + 9), (px - 2, cy + 2), (px - 9, cy), (px - 2, cy - 2),
                    ]
                    dr.polygon(pts, fill=210)
    stars = periodic_blur(np.asarray(star_im, dtype=np.float32) / 255.0, 0.5)
    rgb = lerp_rgb(rgb, hex_rgb(0xfff5fa)[None, None, :], stars * 0.55)
    h = 0.50 + 0.04 * plaster + 0.04 * stars

    # Clean white painted wooden beadboard wainscoting on lower 28% (y: 0.72..1.0)
    wainscot_y = 0.72
    in_wain = yy >= wainscot_y
    bead = 0.5 + 0.5 * np.cos(xs / S * 2.0 * math.pi * 16.0)
    groove = 1.0 - smoothstep(0.0, 0.14, bead)
    white_wood = hex_rgb(0xf6f0f4)[None, None, :] * (0.94 + 0.06 * plaster[..., None])
    white_wood *= (1.0 - 0.12 * groove)[..., None]

    # Chair rail molding at y = 0.70..0.735
    in_rail = (yy >= 0.695) & (yy < 0.73)
    rail_lip = np.exp(-(((yy - 0.712) / 0.008) ** 2))
    rail_col = clamp01(hex_rgb(0xfbf6f9)[None, None, :] * (0.92 + 0.12 * rail_lip[..., None]))
    under_rail_shadow = 1.0 - 0.14 * np.exp(-(((yy - 0.736) / 0.01) ** 2))

    rgb = np.where(in_wain[..., None], white_wood * under_rail_shadow[..., None], rgb)
    h = np.where(in_wain, 0.62 - 0.16 * groove, h)
    rgb = np.where(in_rail[..., None], rail_col, rgb)
    h = np.where(in_rail, 0.80 + 0.10 * rail_lip, h)

    rgb, h = apply_baseboard_and_crown(
        rgb, h, base_frac=0.055, base_hex=0xf2eaf0, crown_frac=0.04, crown_hex=0xf8f2f6,
        floor_damp=0.04, ceil_ao=0.06,
    )
    rgb = shade_heightmap(rgb, h, strength=2.2, spec_strength=0.04, ao_strength=0.18)
    return add_film_grain(rgb, 0.015, 302)


def gen_level974_floor() -> np.ndarray:
    """Soft plush pastel baby-pink bedroom carpet (tactile pile, NOT flat solid color!)."""
    h = carpet_height(S, seed=311, freq_x=28, freq_y=28, rib=0.18)
    velvet = periodic_fbm(S, 4, 4, octaves=4, persistence=0.55, seed=312)
    a = hex_rgb(0xf0bed5)
    b = hex_rgb(0xdfa3c0)
    rgb = lerp_rgb(a[None, None, :], b[None, None, :], velvet)
    rgb *= (0.94 + 0.12 * h[..., None])
    rgb = shade_heightmap(rgb, h, strength=2.4, spec_strength=0.02, ao_strength=0.16)
    return add_film_grain(rgb, 0.016, 313)


def gen_level974_ceiling() -> np.ndarray:
    """Clean cozy pastel-white bedroom ceiling with PIXEL-PERFECT CENTERED warm dome light."""
    plaster = periodic_fbm(S, 16, 16, octaves=4, persistence=0.52, seed=321)
    rgb = hex_rgb(0xf7eef3)[None, None, :] * (0.95 + 0.07 * plaster[..., None])
    h = 0.50 + 0.05 * plaster

    # Subtle clean white recessed molding border along tile edge
    interior, bevel, _, _ = tile_grid_mask(S, 1, 1, grout_px=12.0)
    rgb = lerp_rgb(hex_rgb(0xe6d6e0)[None, None, :], rgb, interior)
    h = 0.65 * (1.0 - interior) + (0.48 + 0.06 * bevel + 0.04 * plaster) * interior

    # Centered circular flush-mount bedroom ceiling dome lamp (center = 256, 256!)
    yy, xx = np.mgrid[0:S, 0:S]
    r = np.sqrt((xx - 255.5) ** 2 + (yy - 255.5) ** 2)
    rim = (r >= 58) & (r <= 72)
    glass = r < 58
    dome_grad = clamp01(1.0 - (r / 58.0) ** 2 * 0.22)

    rgb[rim] = hex_rgb(0xdcb9cb)
    h[rim] = 0.82
    rgb[glass] = clamp01(hex_rgb(0xfffef0)[None, None, :] * (0.92 + 0.14 * dome_grad[..., None]))[glass]
    h[glass] = 0.70 + 0.18 * dome_grad[glass]

    bloom = periodic_blur(glass.astype(np.float32), 28.0) * 0.22 * (~glass)
    rgb = clamp01(rgb + hex_rgb(0xfff5d8)[None, None, :] * bloom[..., None])
    rgb = shade_heightmap(rgb, h, strength=2.0, spec_strength=0.04, ao_strength=0.14)
    return add_film_grain(rgb, 0.014, 322)


# =============================================================================
# Zone 3: Level 37 — "Poolrooms" (Sublimity — Crisp White Ceramic Tiles & Aqua)
# =============================================================================

def gen_pool_wall() -> np.ndarray:
    """Iconic Poolrooms 8x8 luminous porcelain-white square ceramic tiles (zero NearestFilter shimmer!)."""
    n = 8
    interior, bevel, ix, iy = tile_grid_mask(S, n, n, grout_px=3.5)
    rng = np.random.default_rng(401)
    tile_var = rng.uniform(-0.018, 0.018, (n, n)).astype(np.float32)[iy, ix]
    glaze = periodic_fbm(S, 6, 6, octaves=3, persistence=0.5, seed=402)

    tile_col = hex_rgb(0xebf4f6)[None, None, :] * (0.97 + tile_var[..., None] + (glaze - 0.5)[..., None] * 0.035)
    grout_col = hex_rgb(0xb4cad1)[None, None, :]
    rgb = lerp_rgb(grout_col, tile_col, interior)

    h = 0.20 + 0.72 * bevel * interior + 0.025 * glaze
    rgb = shade_heightmap(rgb, h, light_dir=(-0.28, -0.48, 0.83), strength=2.8, spec_strength=0.12, shininess=34.0, ao_strength=0.16, ao_radius=3.5)
    return add_film_grain(rgb, 0.010, 403)


def gen_pool_floor() -> np.ndarray:
    """Submerged pale-aqua 8x8 ceramic pool tiles with smooth toroidal turquoise water caustic web."""
    n = 8
    interior, bevel, ix, iy = tile_grid_mask(S, n, n, grout_px=3.5)
    rng = np.random.default_rng(411)
    tile_var = rng.uniform(-0.022, 0.022, (n, n)).astype(np.float32)[iy, ix]

    tile_col = hex_rgb(0x9edbe6)[None, None, :] * (0.97 + tile_var[..., None])
    grout_col = hex_rgb(0x6da6b3)[None, None, :]
    rgb = lerp_rgb(grout_col, tile_col, interior)

    # Smooth continuous underwater caustic filaments (ridge along Worley cell boundaries F2-F1!)
    _, edge1 = periodic_worley(S, 4, 4, seed=412)
    _, edge2 = periodic_worley(S, 7, 7, seed=413)
    caustic = (1.0 - smoothstep(0.0, 0.16, edge1)) * 0.65 + (1.0 - smoothstep(0.0, 0.14, edge2)) * 0.45
    caustic = periodic_blur(clamp01(caustic), 2.5)

    h = 0.20 + 0.72 * bevel * interior
    rgb = shade_heightmap(rgb, h, strength=2.5, spec_strength=0.08, shininess=28.0, ao_strength=0.15, ao_radius=3.5)
    rgb = clamp01(rgb + hex_rgb(0x8af4ff)[None, None, :] * caustic[..., None] * 0.26)
    return add_film_grain(rgb, 0.010, 414)


def gen_pool_ceiling() -> np.ndarray:
    """Crisp 8x8 white ceramic Poolrooms ceiling with PIXEL-PERFECT CENTERED recessed skylight."""
    rgb = gen_pool_wall()
    interior, bevel, _, _ = tile_grid_mask(S, 8, 8, grout_px=3.5)
    h = 0.20 + 0.72 * bevel * interior

    # Centered square skylight aligned to EXACT 8x8 tile boundaries: tiles 2..6 -> pixels 128..384!
    rgb, h = add_centered_troffer(
        rgb, h, x0=128, y0=128, x1=384, y1=384,
        glow_hex=0xebfeff, frame_hex=0xbcd3da, bloom_radius=28.0, bloom_strength=0.28, prismatic=False,
    )
    return clamp01(rgb)


# =============================================================================
# Zone 4: Level Fun (=)) — Bright Uncanny Children's Party Room
# =============================================================================

def gen_levelfun_wall() -> np.ndarray:
    """Uncanny bright pastel-cream children's party hall wall with crisp colorful geometric stripe dado."""
    yy = np.linspace(0.0, 1.0, S, dtype=np.float32)[:, None]
    xs = np.arange(S, dtype=np.float32)[None, :]
    plaster = periodic_fbm(S, 24, 24, octaves=3, persistence=0.5, seed=501)

    # Bright warm cream-yellow painted drywall (eerie cheerful brightness, ZERO brown horror grime!)
    rgb = hex_rgb(0xf4ecc8)[None, None, :] * (0.96 + 0.06 * plaster[..., None])

    # Crisp pastel vertical party stripes on upper wall (soft, clean, 100% periodic X: 8 repeats)
    col_mod = (xs % 64) / 64.0
    stripe_cols = [
        (0.10, 0.18, 0xe85d75),  # party coral red
        (0.35, 0.43, 0x4ca8e8),  # sky blue
        (0.60, 0.68, 0xf2c138),  # party yellow
        (0.85, 0.93, 0x58c47a),  # mint green
    ]
    for s0, s1, hx in stripe_cols:
        m = ((col_mod >= s0) & (col_mod < s1)) & (yy < 0.68)
        rgb = np.where(m[..., None], lerp_rgb(rgb, hex_rgb(hx)[None, None, :], 0.55), rgb)

    # Lower sky-blue painted washable playroom dado (y: 0.70..1.0)
    in_dado = yy >= 0.70
    dado_col = hex_rgb(0x74b6de)[None, None, :] * (0.95 + 0.08 * plaster[..., None])
    rgb = np.where(in_dado[..., None], dado_col, rgb)

    # Crisp primary-colored horizontal party border band at y: 0.66..0.705 (with repeating flags/diamonds)
    in_band = (yy >= 0.655) & (yy < 0.705)
    band_col = hex_rgb(0xfff9e6)[None, None, :]
    rgb = np.where(in_band[..., None], band_col, rgb)

    # Crisp diamond party pattern inside the horizontal border band (16 exact repeats across 512px)
    band_im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    dr = ImageDraw.Draw(band_im)
    pal = [(235, 68, 92, 255), (56, 168, 240, 255), (248, 200, 38, 255), (72, 198, 114, 255)]
    y_mid = int(0.68 * S)
    for k in range(16):
        cx = k * 32 + 16
        c = pal[k % 4]
        dr.polygon([(cx, y_mid - 10), (cx + 11, y_mid), (cx, y_mid + 10), (cx - 11, y_mid)], fill=c)
    dr.line([(0, int(0.655 * S)), (S, int(0.655 * S))], fill=(215, 70, 90, 255), width=3)
    dr.line([(0, int(0.705 * S)), (S, int(0.705 * S))], fill=(46, 128, 196, 255), width=3)
    b_arr = np.asarray(band_im, dtype=np.float32) / 255.0
    rgb = lerp_rgb(rgb, b_arr[..., :3], b_arr[..., 3])

    h = 0.50 + 0.05 * plaster + 0.14 * in_band.astype(np.float32)
    rgb, h = apply_baseboard_and_crown(
        rgb, h, base_frac=0.055, base_hex=0xf2f0e8, crown_frac=0.035, crown_hex=0xf2f0e8,
        floor_damp=0.04, ceil_ao=0.06,
    )
    rgb = shade_heightmap(rgb, h, strength=2.0, spec_strength=0.04, ao_strength=0.16)
    return add_film_grain(rgb, 0.015, 502)


def gen_levelfun_floor() -> np.ndarray:
    """Classic dark royal-blue playplace/party-hall commercial carpet with crisp toroidal confetti shapes."""
    h = carpet_height(S, seed=511, freq_x=32, freq_y=32, rib=0.24)
    rgb = hex_rgb(0x1f2d5e)[None, None, :] * (0.86 + 0.26 * h[..., None])

    rng = np.random.default_rng(512)
    palette = [(242, 72, 96, 255), (250, 212, 48, 255), (62, 206, 245, 255), (96, 218, 126, 255), (242, 112, 214, 255)]
    shapes = []
    # Stratified jittered 6x6 grid so confetti is evenly balanced with zero clumps or seams
    for gy in range(6):
        for gx in range(6):
            cx = int((gx + 0.2 + 0.6 * rng.random()) * (S / 6))
            cy = int((gy + 0.2 + 0.6 * rng.random()) * (S / 6))
            kind = int(rng.integers(0, 4))
            col = palette[(gx * 3 + gy * 5 + kind) % len(palette)]
            ang = float(rng.uniform(0, 2 * math.pi))
            rad = float(rng.uniform(7.5, 12.5))
            shapes.append((cx, cy, kind, col, ang, rad))

    def draw_confetti(dr: ImageDraw.ImageDraw, ox: int, oy: int) -> None:
        for cx, cy, kind, col, ang, rad in shapes:
            px, py = cx + ox, cy + oy
            if kind == 0:  # crisp triangle
                pts = [(px + math.cos(ang + i * 2.094) * rad, py + math.sin(ang + i * 2.094) * rad) for i in range(3)]
                dr.polygon(pts, fill=col)
            elif kind == 1:  # crisp 5-point party star
                pts = []
                for i in range(10):
                    rr = rad if i % 2 == 0 else rad * 0.45
                    a = ang + i * math.pi / 5.0
                    pts.append((px + math.cos(a) * rr, py + math.sin(a) * rr))
                dr.polygon(pts, fill=col)
            elif kind == 2:  # hollow confetti ring
                r0 = rad * 0.72
                dr.ellipse([px - r0, py - r0, px + r0, py + r0], outline=col, width=3)
            else:  # crisp party streamer pill
                dx, dy = math.cos(ang) * rad, math.sin(ang) * rad
                dr.line([(px - dx, py - dy), (px + dx, py + dy)], fill=col, width=4)

    ov = draw_pil_periodic(draw_confetti)
    rgb = lerp_rgb(rgb, ov[..., :3], ov[..., 3] * 0.88)
    rgb = shade_heightmap(rgb, h, strength=2.2, spec_strength=0.02, ao_strength=0.18)
    return add_film_grain(rgb, 0.018, 513)


def gen_levelfun_ceiling() -> np.ndarray:
    """Clean bright white party-room acoustic drop-ceiling with PIXEL-PERFECT CENTERED 2x2 fluorescent panel."""
    rgb, h = drop_ceiling_base(tile_hex=0xf0eee8, tbar_hex=0xb8bec4, grid_n=4, seed=521, stipple_amp=0.07)
    rgb, h = add_centered_troffer(
        rgb, h, x0=128, y0=128, x1=384, y1=384,
        glow_hex=0xfffdf2, frame_hex=0x9ea5ad, bloom_radius=24.0, bloom_strength=0.24, prismatic=True,
    )
    rgb = shade_heightmap(rgb, h, strength=2.0, spec_strength=0.04, ao_strength=0.18)
    return add_film_grain(rgb, 0.014, 522)


# =============================================================================
# Zone 5: Level ! — "Run For Your Life!" (Red-Lit Infinite Hospital Corridor)
# =============================================================================

def gen_levelrun_wall() -> np.ndarray:
    """Canonical Level ! hospital hallway: pale tiled lower wall, crimson crash-rail, red-lit plaster upper wall."""
    yy = np.linspace(0.0, 1.0, S, dtype=np.float32)[:, None]
    plaster = periodic_fbm(S, 16, 16, octaves=4, persistence=0.52, seed=601)
    grime = periodic_fbm(S, 6, 4, octaves=3, persistence=0.55, seed=602)

    # Upper painted hospital plaster wall bathed in red emergency wash (warm pale rose-gray)
    upper = hex_rgb(0xb47e80)[None, None, :] * (0.90 + 0.14 * plaster[..., None] - 0.08 * grime[..., None])
    # Subtle red emergency light glow from ceiling down onto upper wall
    top_glow = (1.0 - smoothstep(0.0, 0.36, yy)) * 0.22
    upper = clamp01(upper + hex_rgb(0xff3838)[None, None, :] * top_glow[..., None])

    # Lower glazed hospital subway ceramic tiles (y: 0.56..1.0)
    t_int, t_bev, ix, iy = tile_grid_mask(S, 8, 16, grout_px=2.5)
    rng = np.random.default_rng(603)
    tvar = rng.uniform(-0.025, 0.025, (16, 8)).astype(np.float32)[iy, ix]
    lower_tile = hex_rgb(0x9a6b6d)[None, None, :] * (0.96 + tvar[..., None])
    lower_grout = hex_rgb(0x523134)[None, None, :]
    lower = lerp_rgb(lower_grout, lower_tile, t_int)

    in_lower = yy >= 0.56
    rgb = np.where(in_lower[..., None], lower, upper)
    h = np.where(in_lower, 0.40 + 0.35 * t_bev * t_int, 0.50 + 0.06 * plaster)

    # Thick hospital bumper/crash rail + red emergency corridor stripe at waist height (y: 0.50..0.565)
    in_rail = (yy >= 0.505) & (yy < 0.565)
    rail_bevel = np.sin(clamp01((yy - 0.505) / 0.06) * math.pi)
    rail_col = hex_rgb(0x8e191e)[None, None, :] * (0.72 + 0.40 * rail_bevel[..., None])
    # Stainless steel trim strip along center of crash rail
    in_strip = (yy >= 0.528) & (yy < 0.542)
    rail_col = np.where(in_strip[..., None], hex_rgb(0xd4a4a6)[None, None, :], rail_col)
    # Shadow below crash rail
    rail_shadow = 1.0 - 0.25 * np.exp(-(((yy - 0.578) / 0.014) ** 2))
    rgb *= rail_shadow[..., None]
    rgb = np.where(in_rail[..., None], rail_col, rgb)
    h = np.where(in_rail, 0.85 + 0.12 * rail_bevel, h)

    # Thin warning crimson stripe high on wall (y: 0.14..0.175)
    in_hi = (yy >= 0.145) & (yy < 0.175)
    rgb = np.where(in_hi[..., None], hex_rgb(0xb82228)[None, None, :], rgb)

    rgb, h = apply_baseboard_and_crown(
        rgb, h, base_frac=0.055, base_hex=0x38191b, floor_damp=0.14, ceil_ao=0.12
    )
    rgb = shade_heightmap(rgb, h, strength=2.8, spec_strength=0.07, shininess=24.0, ao_strength=0.22)
    return add_film_grain(rgb, 0.02, 604)


def gen_levelrun_floor() -> np.ndarray:
    """Red-lit speckled hospital VCT linoleum floor tiles (8x8 crisp squares with subtle wax sheen)."""
    n = 8
    interior, bevel, ix, iy = tile_grid_mask(S, n, n, grout_px=2.5)
    checker = ((ix + iy) % 2).astype(np.float32)
    col_a = hex_rgb(0x7c3438)
    col_b = hex_rgb(0x6b2a2e)
    rgb = lerp_rgb(col_a[None, None, :], col_b[None, None, :], checker)

    # Authentic hospital VCT terrazzo vinyl speckles
    fleck_hi = smoothstep(0.76, 0.88, periodic_value_noise(S, 64, 64, 611))
    fleck_lo = smoothstep(0.76, 0.88, periodic_value_noise(S, 64, 64, 612))
    rgb = lerp_rgb(rgb, hex_rgb(0xb8666a)[None, None, :], fleck_hi * 0.45)
    rgb = lerp_rgb(rgb, hex_rgb(0x3a1215)[None, None, :], fleck_lo * 0.40)

    # Subtle glossy corridor wax reflection streaks
    sheen = periodic_fbm(S, 4, 8, octaves=3, persistence=0.5, seed=613)
    rgb *= (0.90 + 0.22 * sheen[..., None])
    rgb = lerp_rgb(hex_rgb(0x3a1417)[None, None, :], rgb, interior)

    h = 0.25 + 0.55 * bevel * interior + 0.04 * sheen
    rgb = shade_heightmap(rgb, h, strength=2.2, spec_strength=0.10, shininess=30.0, ao_strength=0.20)
    return add_film_grain(rgb, 0.018, 614)


def gen_levelrun_ceiling() -> np.ndarray:
    """Red-lit hospital acoustic drop-ceiling with FLUSH-ALIGNED PIXEL-PERFECT CENTERED crimson emergency troffer."""
    rgb, h = drop_ceiling_base(tile_hex=0x6e3135, tbar_hex=0x3c1618, grid_n=4, seed=621, stipple_amp=0.09, offset_y=0.5)
    rgb, h = add_centered_troffer(
        rgb, h, x0=128, y0=192, x1=384, y1=320,
        glow_hex=0xff3b3b, frame_hex=0x381214, bloom_radius=28.0, bloom_strength=0.42, louver_bars=2, prismatic=False,
    )
    rgb = shade_heightmap(rgb, h, strength=2.4, spec_strength=0.05, ao_strength=0.22)
    return add_film_grain(rgb, 0.02, 622)


# =============================================================================
# Zone 6: Level 94 — "Motion" (Surreal Toy-Like White Suburban Houses & Meadow)
# =============================================================================

def gen_level94_wall() -> np.ndarray:
    """Iconic Level 94 surreal claymation-like cream stucco suburban house facade with symmetric windows."""
    stucco = periodic_fbm(S, 24, 24, octaves=4, persistence=0.55, seed=701)
    broad = periodic_fbm(S, 4, 4, octaves=3, persistence=0.5, seed=702)
    # Chalky warm cream-white matte plaster (exact Level 94 Motion house tone!)
    rgb = hex_rgb(0xeae4d2)[None, None, :] * (0.94 + 0.08 * broad[..., None] + (stucco - 0.5)[..., None] * 0.06)
    h = 0.50 + 0.08 * stucco

    # Subtle horizontal clapboard/stucco shadow lines + foundation plinth at bottom
    yy, xx = np.mgrid[0:S, 0:S]

    # 2x2 PIXEL-PERFECT SYMMETRIC surreal suburban house windows:
    # Centers at x = 136, 376 (symmetric around 256!) and y = 154, 344!
    win_centers = [(136, 154), (376, 154), (136, 344), (376, 344)]
    w_half, h_half = 48, 46
    for cx, cy in win_centers:
        # Outer white wood trim frame
        in_trim = (np.abs(xx - cx) <= w_half + 8) & (np.abs(yy - cy) <= h_half + 8)
        in_sill = (np.abs(xx - cx) <= w_half + 12) & (yy >= cy + h_half + 3) & (yy <= cy + h_half + 13)
        in_glass = (np.abs(xx - cx) <= w_half) & (np.abs(yy - cy) <= h_half)
        under_sill = (np.abs(xx - cx) <= w_half + 11) & (yy > cy + h_half + 13) & (yy <= cy + h_half + 22)
        rgb[under_sill] *= 0.84

        rgb[in_trim] = hex_rgb(0xf7f4ec)
        h[in_trim] = 0.72
        rgb[in_sill] = hex_rgb(0xd8d2c2)
        h[in_sill] = 0.80

        # Deep eerie slate-blue-black interior glass with soft overcast reflection
        gy = clamp01((yy - (cy - h_half)) / (2.0 * h_half))
        glass_col = lerp_rgb(hex_rgb(0x161d26)[None, None, :], hex_rgb(0x323f4d)[None, None, :], gy * 0.72)
        rgb[in_glass] = glass_col[in_glass]
        h[in_glass] = 0.20

        # Crisp centered cross-mullions (+) inside each window
        in_mull = in_glass & ((np.abs(xx - cx) <= 3) | (np.abs(yy - cy) <= 3))
        rgb[in_mull] = hex_rgb(0xf2eee4)
        h[in_mull] = 0.62

    rgb, h = apply_baseboard_and_crown(
        rgb, h, base_frac=0.07, base_hex=0x9c998e, crown_frac=0.04, crown_hex=0xdcd6c6,
        floor_damp=0.10, ceil_ao=0.16,
    )
    rgb = shade_heightmap(rgb, h, strength=2.6, spec_strength=0.03, ao_strength=0.20)
    return add_film_grain(rgb, 0.016, 703)


def gen_level94_floor() -> np.ndarray:
    """Surreal vibrant dreamcore manicured meadow grass (100% periodic, crisp under NearestFilter)."""
    broad = periodic_fbm(S, 3, 3, octaves=4, persistence=0.55, seed=711)
    blades = periodic_fbm(S, 32, 32, octaves=3, persistence=0.60, seed=712)
    clumps = periodic_fbm(S, 12, 12, octaves=3, persistence=0.55, seed=713)

    lush = hex_rgb(0x74aa46)
    deep = hex_rgb(0x4b792e)
    sun = hex_rgb(0x96bf56)
    rgb = lerp_rgb(deep[None, None, :], lush[None, None, :], clamp01(0.55 * broad + 0.45 * clumps))
    rgb = lerp_rgb(rgb, sun[None, None, :], smoothstep(0.58, 0.85, blades) * 0.35)

    h = 0.35 * broad + 0.65 * blades
    rgb = shade_heightmap(rgb, h, strength=2.8, spec_strength=0.02, ao_strength=0.22)
    return add_film_grain(rgb, 0.018, 714)


# =============================================================================
# Zone 7: Level 3999 — "The True Ending" (Endless Neon Arcade & Space Glass Wall)
# =============================================================================

def gen_level3999_wall() -> np.ndarray:
    """100% X&Y periodic sleek dark metallic curtain-wall overlooking starry deep-space nebula."""
    interior, bevel, ix, iy = tile_grid_mask(S, 2, 2, grout_px=14.0)
    neb1 = periodic_fbm(S, 2, 2, octaves=4, persistence=0.55, seed=801)
    neb2 = periodic_fbm(S, 3, 3, octaves=4, persistence=0.55, seed=802)

    # Deep space void + subtle magenta/cyan cosmic nebula behind glass
    space = make_canvas(0x070614)
    space = lerp_rgb(space, hex_rgb(0x28114d)[None, None, :], smoothstep(0.42, 0.82, neb1) * 0.55)
    space = lerp_rgb(space, hex_rgb(0x0c3454)[None, None, :], smoothstep(0.48, 0.85, neb2) * 0.45)

    # Crisp subtle distant starfield (periodic)
    stars_n = periodic_value_noise(S, 128, 128, 803)
    stars = smoothstep(0.965, 0.995, stars_n)
    space = clamp01(space + stars[..., None] * 0.85)

    # Subtle diagonal glass sheen reflection inside each pane
    yy, xx = np.mgrid[0:S, 0:S]
    px = (xx % 256) / 256.0
    py = (yy % 256) / 256.0
    sheen = np.exp(-(((px + py - 0.85) / 0.14) ** 2)) * 0.11
    space = clamp01(space + hex_rgb(0x64d2ff)[None, None, :] * sheen[..., None])

    # Brushed gunmetal aluminum mullion frame + thin cyan accent edge line
    frame = hex_rgb(0x242838)[None, None, :] * (0.90 + 0.16 * periodic_fbm(S, 16, 16, octaves=2, seed=804)[..., None])
    rgb = lerp_rgb(frame, space, interior)
    # Subtle neon cyan edge highlight along inner glass bead
    edge_glow = (interior > 0.05) & (bevel < 0.45)
    rgb[edge_glow] = lerp_rgb(rgb[edge_glow], hex_rgb(0x22d3ee), 0.25)

    h = 0.85 * (1.0 - interior) + (0.25 + 0.15 * (1.0 - bevel)) * interior
    rgb = shade_heightmap(rgb, h, strength=3.0, spec_strength=0.14, shininess=36.0, ao_strength=0.22)
    return add_film_grain(rgb, 0.014, 805)


def gen_level3999_floor() -> np.ndarray:
    """Iconic 90s blacklight neon arcade / bowling-alley cosmic carpet (sharp vector shapes, 100% periodic!)."""
    h = carpet_height(S, seed=811, freq_x=32, freq_y=32, rib=0.22)
    rgb = hex_rgb(0x0d0a20)[None, None, :] * (0.85 + 0.28 * h[..., None])

    rng = np.random.default_rng(812)
    neon_pal = [
        (34, 211, 238, 255),   # electric cyan
        (236, 72, 153, 255),   # hot magenta
        (250, 204, 21, 255),   # arcade yellow
        (168, 85, 247, 255),   # UV violet
        (52, 211, 153, 255),   # laser mint
    ]
    motifs = []
    for gy in range(5):
        for gx in range(5):
            cx = int((gx + 0.22 + 0.56 * rng.random()) * (S / 5))
            cy = int((gy + 0.22 + 0.56 * rng.random()) * (S / 5))
            kind = (gx * 2 + gy * 3) % 5
            col = neon_pal[(gx + gy * 2) % len(neon_pal)]
            ang = float(rng.uniform(0, 2 * math.pi))
            motifs.append((cx, cy, kind, col, ang))

    def draw_arcade(dr: ImageDraw.ImageDraw, ox: int, oy: int) -> None:
        for cx, cy, kind, col, ang in motifs:
            px, py = cx + ox, cy + oy
            if kind == 0:  # hollow neon triangle
                pts = [(px + math.cos(ang + i * 2.094) * 15, py + math.sin(ang + i * 2.094) * 15) for i in range(3)]
                dr.polygon(pts, outline=col, width=3)
            elif kind == 1:  # concentric cosmic planet ring
                dr.ellipse([px - 11, py - 11, px + 11, py + 11], outline=col, width=3)
                dr.ellipse([px - 4, py - 4, px + 4, py + 4], fill=col)
            elif kind == 2:  # 90s lightning zigzag
                c, s = math.cos(ang), math.sin(ang)
                raw = [(-16, -4), (-5, 5), (4, -5), (16, 4)]
                pts = [(px + x * c - y * s, py + x * s + y * c) for x, y in raw]
                dr.line(pts, fill=col, width=3)
            elif kind == 3:  # sharp 4-point arcade sparkle star
                pts = [
                    (px, py - 14), (px + 4, py - 4), (px + 14, py), (px + 4, py + 4),
                    (px, py + 14), (px - 4, py + 4), (px - 14, py), (px - 4, py - 4),
                ]
                dr.polygon(pts, fill=col)
            else:  # retro geometric arc + dot cluster
                dr.arc([px - 12, py - 12, px + 12, py + 12], start=0, end=210, fill=col, width=3)
                dr.ellipse([px - 2, py - 2, px + 2, py + 2], fill=col)

    ov = draw_pil_periodic(draw_arcade)
    # Soft UV glow halo around neon motifs
    halo = periodic_blur(ov[..., :3] * ov[..., 3:4], 4.5)
    rgb = clamp01(rgb + halo * 0.45)
    rgb = lerp_rgb(rgb, ov[..., :3], ov[..., 3] * 0.92)
    rgb = shade_heightmap(rgb, h, strength=2.0, spec_strength=0.02, ao_strength=0.16)
    return add_film_grain(rgb, 0.016, 813)


def gen_level3999_ceiling() -> np.ndarray:
    """Dark matte arcade acoustic ceiling with PIXEL-PERFECT CENTERED symmetrical cyan+magenta neon bars."""
    rgb, h = drop_ceiling_base(tile_hex=0x171526, tbar_hex=0x282640, grid_n=4, seed=821, stipple_amp=0.08)
    # Two symmetrical centered horizontal neon bars: y=200..224 (cyan) & y=288..312 (magenta), x=96..416
    rgb, h = add_centered_troffer(
        rgb, h, x0=96, y0=196, x1=416, y1=228,
        glow_hex=0x38e8ff, frame_hex=0x23263d, bloom_radius=20.0, bloom_strength=0.40, prismatic=False,
    )
    rgb, h = add_centered_troffer(
        rgb, h, x0=96, y0=284, x1=416, y1=316,
        glow_hex=0xf452b4, frame_hex=0x23263d, bloom_radius=20.0, bloom_strength=0.40, prismatic=False,
    )
    rgb = shade_heightmap(rgb, h, strength=2.2, spec_strength=0.05, ao_strength=0.18)
    return add_film_grain(rgb, 0.015, 822)


# =============================================================================
# Zone 8: Level 188 — "The Courtyard of Windows" (Heathrow Holiday Inn T4!)
# =============================================================================

def gen_level188_wall() -> np.ndarray:
    """
    Canonical Level 188 Courtyard of Windows:
    Cream/off-white precast concrete facade with 2 perfectly centered, deep-recessed rectangular
    hotel windows per 1-story tile (3 exact stories on 10.44m wall -> ZERO moire, ZERO cut windows!).
    100% periodic X and Y!
    """
    stucco = periodic_fbm(S, 16, 16, octaves=4, persistence=0.55, seed=901)
    weath = periodic_fbm(S, 6, 4, octaves=3, persistence=0.55, seed=902)
    # Iconic overcast Heathrow pale beige-cream precast concrete facade
    rgb = hex_rgb(0xd8d4c8)[None, None, :] * (0.93 + 0.10 * stucco[..., None] - 0.06 * weath[..., None])
    h = 0.72 + 0.06 * stucco

    yy, xx = np.mgrid[0:S, 0:S]
    # Crisp architectural precast concrete panel joints (horizontal floor slab at y=0/512, vertical at x=0/256)
    h_joint = (yy < 6) | (yy >= S - 6)
    v_joint = (np.abs(xx - 256) <= 2) | (xx < 2) | (xx >= S - 2)
    rgb[h_joint] *= 0.80
    rgb[v_joint] *= 0.88
    h[h_joint] = 0.42
    h[v_joint] = 0.52

    # 2 hotel windows per 4m x 3.48m story: centered at x = 128 and x = 384, y = 256 (dead center!)
    # Window opening: 148px wide x 236px tall (clean architectural hotel proportions!)
    for idx, cx in enumerate((128, 384)):
        wx0, wx1 = cx - 74, cx + 74
        wy0, wy1 = 138, 374

        # Subtle rain-drip weathering streak below window sill
        drip = (xx >= wx0) & (xx <= wx1) & (yy > wy1 + 10) & (yy < wy1 + 70)
        drip_fade = clamp01(1.0 - (yy - (wy1 + 10)) / 60.0) * 0.11
        rgb = np.where((drip)[..., None], rgb * (1.0 - drip_fade)[..., None], rgb)

        # Recessed concrete architectural surround (outer bevel)
        in_recess = (xx >= wx0 - 10) & (xx <= wx1 + 10) & (yy >= wy0 - 10) & (yy <= wy1 + 10)
        in_frame = (xx >= wx0) & (xx <= wx1) & (yy >= wy0) & (yy <= wy1)
        in_glass = (xx >= wx0 + 8) & (xx <= wx1 - 8) & (yy >= wy0 + 8) & (yy <= wy1 - 8)
        in_sill = (xx >= wx0 - 12) & (xx <= wx1 + 12) & (yy >= wy1 + 2) & (yy <= wy1 + 14)

        # Deep overhang shadow at top of recess (gives unmistakable 3D hotel-courtyard depth!)
        rgb[in_recess] = hex_rgb(0xb8b4a8)
        h[in_recess] = 0.48
        top_reveal = in_recess & (yy < wy0 + 6)
        rgb[top_reveal] *= 0.65

        # Crisp dark aluminum window frame
        rgb[in_frame] = hex_rgb(0x3a3d40)
        h[in_frame] = 0.38

        # Realistic interior: left window dark empty room w/ pale sky glass reflection;
        # right window has slightly drawn pale-beige hotel curtain on one side (iconic Level 188 eeriness!)
        gy = clamp01((yy - wy0) / max(1.0, float(wy1 - wy0)))
        gx = clamp01((xx - wx0) / max(1.0, float(wx1 - wx0)))
        if idx == 0:
            glass = lerp_rgb(hex_rgb(0x13161b)[None, None, :], hex_rgb(0x2c333c)[None, None, :], gy * 0.65)
            # Subtle overcast sky reflection diagonal
            refl = np.exp(-(((gx * 0.7 + gy * 0.5 - 0.55) / 0.18) ** 2)) * 0.14
            glass = clamp01(glass + hex_rgb(0xbcc6cc)[None, None, :] * refl[..., None])
        else:
            # Slightly lighter dimly-lit room + drawn beige curtain on right 38%
            glass = lerp_rgb(hex_rgb(0x1f2224)[None, None, :], hex_rgb(0x3a3b36)[None, None, :], gy * 0.6)
            curtain_fold = 0.85 + 0.15 * np.sin(gx * 34.0)
            curtain = hex_rgb(0x9a9484)[None, None, :] * curtain_fold[..., None] * (0.75 + 0.25 * gy[..., None])
            in_curt = gx > 0.60
            glass = np.where(in_curt[..., None], curtain, glass)

        rgb[in_glass] = glass[in_glass]
        h[in_glass] = 0.15

        # Vertical center mullion + upper transom bar
        mull = in_glass & ((np.abs(xx - cx) <= 3) | (np.abs(yy - (wy0 + 72)) <= 3))
        rgb[mull] = hex_rgb(0x464a4e)
        h[mull] = 0.40

        # Stone window sill projecting slightly outward
        rgb[in_sill] = hex_rgb(0xe2dfd4)
        h[in_sill] = 0.84

    rgb = shade_heightmap(rgb, h, light_dir=(-0.25, -0.60, 0.76), strength=3.2, spec_strength=0.05, ao_strength=0.28)
    return add_film_grain(rgb, 0.018, 903)


def gen_level188_floor() -> np.ndarray:
    """Level 188 courtyard overcast concrete paving slabs (4x4 clean architectural pavers)."""
    n = 4
    interior, bevel, ix, iy = tile_grid_mask(S, n, n, grout_px=5.0)
    rng = np.random.default_rng(911)
    slab_tint = rng.uniform(-0.045, 0.045, (n, n)).astype(np.float32)[iy, ix]
    grit = periodic_fbm(S, 32, 32, octaves=3, persistence=0.55, seed=912)
    damp = periodic_fbm(S, 4, 4, octaves=3, persistence=0.55, seed=913)

    paver = hex_rgb(0x9a9c94)[None, None, :] * (0.94 + slab_tint[..., None] + (grit - 0.5)[..., None] * 0.12)
    paver = lerp_rgb(paver, hex_rgb(0x7c8077)[None, None, :], smoothstep(0.45, 0.80, damp) * 0.45)
    mortar = hex_rgb(0x5a5d56)[None, None, :]
    rgb = lerp_rgb(mortar, paver, interior)

    h = 0.20 + (0.55 * bevel + 0.15 * grit) * interior
    rgb = shade_heightmap(rgb, h, strength=2.8, spec_strength=0.04, ao_strength=0.24)
    return add_film_grain(rgb, 0.02, 914)


# =============================================================================
# Zone 9: Level 4 — "Abandoned Office" (Stark 90s Corporate Drywall & Carpet)
# =============================================================================

def gen_level4_wall() -> np.ndarray:
    """Canonical Level 4 empty 1990s corporate office: two-tone drywall, acoustic fabric dado & vinyl cove base."""
    plaster = periodic_fbm(S, 32, 32, octaves=3, persistence=0.52, seed=1001)
    broad = periodic_fbm(S, 4, 4, octaves=3, persistence=0.5, seed=1002)
    yy = np.linspace(0.0, 1.0, S, dtype=np.float32)[:, None]

    # Upper desaturated cool corporate beige-gray painted drywall
    upper = hex_rgb(0xc4cacd)[None, None, :] * (0.93 + 0.09 * broad[..., None] + (plaster - 0.5)[..., None] * 0.05)
    # Subtle overhead cool fluorescent ceiling wash
    upper = clamp01(upper + hex_rgb(0xe8f4fa)[None, None, :] * (1.0 - smoothstep(0.0, 0.28, yy))[..., None] * 0.06)

    # Lower slightly darker corporate gray acoustic vinyl/fabric wall panel (y: 0.64..1.0)
    weave = periodic_fbm(S, 48, 24, octaves=2, persistence=0.5, seed=1004)
    lower = hex_rgb(0xa3acb3)[None, None, :] * (0.94 + 0.09 * weave[..., None])
    in_lower = yy >= 0.64
    rgb = np.where(in_lower[..., None], lower, upper)

    # Crisp modular corporate partition vertical reveal seams (2 panels per 4m cell -> x=0, 256)
    xs = np.arange(S, dtype=np.float32)
    seam = np.exp(-((np.minimum(xs % 256, 256 - (xs % 256)) / 1.8) ** 2))[None, :]
    rgb *= (1.0 - 0.18 * seam)[..., None]

    # Brushed aluminum horizontal chair-rail / cable-tray molding at y=0.625..0.652
    in_trim = (yy >= 0.625) & (yy < 0.652)
    trim_bev = np.sin(clamp01((yy - 0.625) / 0.027) * math.pi)
    trim_col = hex_rgb(0x8a939b)[None, None, :] * (0.85 + 0.28 * trim_bev[..., None])
    under_sh = 1.0 - 0.14 * np.exp(-(((yy - 0.660) / 0.01) ** 2))
    rgb *= under_sh[..., None]
    rgb = np.where(in_trim[..., None], trim_col, rgb)

    h = np.where(in_lower, 0.52 + 0.06 * weave, 0.50 + 0.05 * plaster) - 0.16 * seam
    h = np.where(in_trim, 0.78 + 0.10 * trim_bev, h)
    rgb, h = apply_baseboard_and_crown(
        rgb, h, base_frac=0.055, base_hex=0x3d444b, floor_damp=0.07, ceil_ao=0.14
    )
    rgb = shade_heightmap(rgb, h, strength=2.4, spec_strength=0.04, ao_strength=0.18)
    return add_film_grain(rgb, 0.016, 1003)


def gen_level4_floor() -> np.ndarray:
    """1990s corporate office 4x4 modular loop-pile carpet tiles with alternating quarter-turn nap!"""
    n = 4
    interior, bevel, ix, iy = tile_grid_mask(S, n, n, grout_px=2.0)
    checker = ((ix + iy) % 2).astype(np.float32)

    h_a = carpet_height(S, seed=1011, freq_x=32, freq_y=16, rib=0.22)
    h_b = np.rot90(h_a)  # Exact quarter-turn fiber orientation like real commercial carpet tiles!
    h = np.where(checker > 0.5, h_b, h_a)

    col_a = hex_rgb(0x6b747d)
    col_b = hex_rgb(0x636c75)
    rgb = lerp_rgb(col_a[None, None, :], col_b[None, None, :], checker)
    rgb *= (0.93 + 0.14 * h[..., None])
    rgb = lerp_rgb(hex_rgb(0x505861)[None, None, :], rgb, interior)

    rgb = shade_heightmap(rgb, 0.35 + 0.45 * h * interior, strength=1.8, spec_strength=0.02, ao_strength=0.14)
    return add_film_grain(rgb, 0.016, 1012)


def gen_level4_ceiling() -> np.ndarray:
    """Corporate office 4x4 white drop ceiling with FLUSH-ALIGNED PIXEL-PERFECT CENTERED cool fluorescent troffer."""
    rgb, h = drop_ceiling_base(tile_hex=0xd5dce0, tbar_hex=0x9099a0, grid_n=4, seed=1021, stipple_amp=0.09, offset_y=0.5)
    rgb, h = add_centered_troffer(
        rgb, h, x0=128, y0=192, x1=384, y1=320,
        glow_hex=0xeaf8ff, frame_hex=0x7f8992, bloom_radius=24.0, bloom_strength=0.28, louver_bars=3, prismatic=False,
    )
    rgb = shade_heightmap(rgb, h, strength=2.2, spec_strength=0.04, ao_strength=0.20)
    return add_film_grain(rgb, 0.015, 1022)


# =============================================================================
# Zone 10: Level 5 — "Terror Hotel" (1920s Vintage Burgundy Damask & Mahogany)
# =============================================================================

def gen_level5_wall() -> np.ndarray:
    """Canonical 1920s Terror Hotel: rich mahogany raised-panel wainscoting + burgundy-gold Victorian damask."""
    yy, xx = np.mgrid[0:S, 0:S]
    yf = yy / float(S)
    fabric = periodic_fbm(S, 32, 32, octaves=3, persistence=0.5, seed=1101)
    aged = periodic_fbm(S, 4, 4, octaves=3, persistence=0.55, seed=1102)

    # Deep oxblood-burgundy silk wallpaper base
    rgb = hex_rgb(0x52171e)[None, None, :] * (0.88 + 0.18 * aged[..., None] + (fabric - 0.5)[..., None] * 0.08)

    # Crisp repeating Victorian damask diamond/fleur-de-lis wallpaper pattern (4 cols x 4 rows)
    dam_im = Image.new("L", (S, S), 0)
    dr = ImageDraw.Draw(dam_im)
    step = 128
    for row in range(4):
        for col in range(4):
            cx = col * step + step // 2
            cy = row * step + step // 2
            # Ornate ogee diamond frame
            pts = [(cx, cy - 52), (cx + 42, cy), (cx, cy + 52), (cx - 42, cy)]
            dr.polygon(pts, outline=195, width=4)
            pts2 = [(cx, cy - 42), (cx + 32, cy), (cx, cy + 42), (cx - 32, cy)]
            dr.polygon(pts2, outline=130, width=2)
            # Inner Victorian stylized fleur/medallion
            dr.ellipse([cx - 10, cy - 22, cx + 10, cy + 22], fill=215)
            dr.ellipse([cx - 22, cy - 9, cx + 22, cy + 9], fill=175)
            dr.polygon([(cx, cy - 30), (cx + 12, cy), (cx, cy + 30), (cx - 12, cy)], fill=235)
            dr.ellipse([cx - 5, cy - 5, cx + 5, cy + 5], fill=90)
            # Corner floral rosettes at tile intersections (0, 128, 256, 384)
            rx, ry = col * step, row * step
            for ox in (0, S):
                for oy in (0, S):
                    px, py = rx + ox, ry + oy
                    if -24 <= px <= S + 24 and -24 <= py <= S + 24:
                        dr.polygon([(px, py - 14), (px + 14, py), (px, py + 14), (px - 14, py)], fill=180)
                        dr.ellipse([px - 5, py - 5, px + 5, py + 5], fill=230)

    damask = periodic_blur(np.asarray(dam_im, dtype=np.float32) / 255.0, 0.7)
    gold_silk = hex_rgb(0xa47c3e)
    rgb = lerp_rgb(rgb, gold_silk[None, None, :], damask * 0.56)
    h = 0.48 + 0.05 * fabric + 0.10 * damask

    # Rich dark mahogany raised-panel wainscoting on lower 31% (y: 0.69..1.0)
    in_wain = yf >= 0.69
    wg = wood_grain(S, seed=1103, vertical=True, rings=22.0)
    mahog = lerp_rgb(hex_rgb(0x2c140e)[None, None, :], hex_rgb(0x4c2419)[None, None, :], wg)

    # 2 symmetric recessed raised wood panels per 4m wall (x: 24..232 and 280..488, y: 374..472)
    h_wain = np.full((S, S), 0.66, dtype=np.float32)
    for px0, px1 in ((24, 232), (280, 488)):
        py0, py1 = 376, 472
        in_outer = (xx >= px0) & (xx <= px1) & (yy >= py0) & (yy <= py1)
        in_inner = (xx >= px0 + 14) & (xx <= px1 - 14) & (yy >= py0 + 12) & (yy <= py1 - 12)
        h_wain[in_outer] = 0.42
        h_wain[in_inner] = 0.74
        # Slight darkening in panel groove
        groove = in_outer & (~in_inner)
        mahog[groove] *= 0.78

    rgb = np.where(in_wain[..., None], mahog, rgb)
    h = np.where(in_wain, h_wain, h)

    # Gilded mahogany chair rail molding (y: 0.67..0.705)
    in_rail = (yf >= 0.67) & (yf < 0.705)
    rail_lip = np.sin(clamp01((yf - 0.67) / 0.035) * math.pi)
    rail_col = lerp_rgb(hex_rgb(0x3a1a12)[None, None, :], hex_rgb(0xb88f46)[None, None, :], rail_lip * 0.38)
    rgb = np.where(in_rail[..., None], rail_col, rgb)
    h = np.where(in_rail, 0.82 + 0.14 * rail_lip, h)

    rgb, h = apply_baseboard_and_crown(
        rgb, h, base_frac=0.055, base_hex=0x26100b, crown_frac=0.055, crown_hex=0x341710,
        floor_damp=0.10, ceil_ao=0.16,
    )
    rgb = shade_heightmap(rgb, h, strength=3.0, spec_strength=0.08, shininess=26.0, ao_strength=0.26)
    return add_film_grain(rgb, 0.018, 1104)


def gen_level5_floor() -> np.ndarray:
    """Iconic 1920s Art Deco / Victorian luxury hotel woven hallway carpet (burgundy, antique gold & cream)."""
    h = carpet_height(S, seed=1111, freq_x=32, freq_y=32, rib=0.25)
    rgb = hex_rgb(0x4c1319)[None, None, :] * (0.86 + 0.24 * h[..., None])

    # Crisp, symmetrical 100% periodic 1920s Art Deco geometric carpet lattice (4x4 repeats)
    pat_im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    dr = ImageDraw.Draw(pat_im)
    gold = (196, 152, 72, 255)
    cream = (224, 198, 138, 255)
    dark = (42, 10, 14, 255)
    step = 128
    for row in range(4):
        for col in range(4):
            cx = col * step + step // 2
            cy = row * step + step // 2
            # Interlocking octagonal Art Deco medallion
            r1, r2 = 54, 38
            oct1 = [(cx + int(math.cos(i * math.pi / 4 + math.pi / 8) * r1),
                     cy + int(math.sin(i * math.pi / 4 + math.pi / 8) * r1)) for i in range(8)]
            dr.polygon(oct1, outline=gold, width=4)
            oct2 = [(cx + int(math.cos(i * math.pi / 4 + math.pi / 8) * r2),
                     cy + int(math.sin(i * math.pi / 4 + math.pi / 8) * r2)) for i in range(8)]
            dr.polygon(oct2, fill=dark, outline=cream, width=2)
            # Center Art Deco diamond sunburst
            dr.polygon([(cx, cy - 22), (cx + 22, cy), (cx, cy + 22), (cx - 22, cy)], fill=gold)
            dr.polygon([(cx, cy - 11), (cx + 11, cy), (cx, cy + 11), (cx - 11, cy)], fill=dark)
            dr.ellipse([cx - 4, cy - 4, cx + 4, cy + 4], fill=cream)
            # Connecting geometric corner crossbars
            dr.line([(cx - 64, cy), (cx - 50, cy)], fill=gold, width=4)
            dr.line([(cx + 50, cy), (cx + 64, cy)], fill=gold, width=4)
            dr.line([(cx, cy - 64), (cx, cy - 50)], fill=gold, width=4)
            dr.line([(cx, cy + 50), (cx, cy + 64)], fill=gold, width=4)

    ov = np.asarray(pat_im, dtype=np.float32) / 255.0
    rgb = lerp_rgb(rgb, ov[..., :3], ov[..., 3] * 0.85)
    rgb = shade_heightmap(rgb, h, strength=2.4, spec_strength=0.03, ao_strength=0.20)
    return add_film_grain(rgb, 0.018, 1112)


def gen_level5_ceiling() -> np.ndarray:
    """1920s vintage luxury hotel ornate coffered antique plaster/tin ceiling (NOT rough stone bricks!)."""
    plaster = periodic_fbm(S, 16, 16, octaves=4, persistence=0.52, seed=1121)
    # 2x2 symmetrical mahogany-framed recessed plaster coffers with antique gold pressed-tin detail
    interior, bevel, _, _ = tile_grid_mask(S, 2, 2, grout_px=34.0)
    inner_int, inner_bev, _, _ = tile_grid_mask(S, 2, 2, grout_px=64.0)

    beam_col = hex_rgb(0x3a2117)[None, None, :] * (0.90 + 0.16 * wood_grain(S, 1122, vertical=False)[..., None])
    gold_trim = hex_rgb(0x9a7a42)[None, None, :]
    panel_col = hex_rgb(0x887252)[None, None, :] * (0.92 + 0.14 * plaster[..., None])

    rgb = lerp_rgb(beam_col, gold_trim, interior)
    rgb = lerp_rgb(rgb, panel_col, inner_int)
    h = 0.90 * (1.0 - interior) + 0.68 * (interior - inner_int) + (0.38 + 0.16 * inner_bev + 0.06 * plaster) * inner_int

    # Ornate centered antique gold medallion rosette inside each coffer (at 128,128 / 384,128 / 128,384 / 384,384)
    med_im = Image.new("L", (S, S), 0)
    dr = ImageDraw.Draw(med_im)
    for cy in (128, 384):
        for cx in (128, 384):
            dr.ellipse([cx - 38, cy - 38, cx + 38, cy + 38], outline=210, width=4)
            dr.ellipse([cx - 26, cy - 26, cx + 26, cy + 26], outline=160, width=2)
            for k in range(8):
                a = k * math.pi / 4.0
                px = cx + int(math.cos(a) * 20)
                py = cy + int(math.sin(a) * 20)
                dr.ellipse([px - 7, py - 7, px + 7, py + 7], fill=190)
            dr.ellipse([cx - 10, cy - 10, cx + 10, cy + 10], fill=240)
    med = periodic_blur(np.asarray(med_im, dtype=np.float32) / 255.0, 0.8)
    rgb = lerp_rgb(rgb, hex_rgb(0xc29e58)[None, None, :], med * 0.55)
    h = clamp01(h + med * 0.18)

    rgb = shade_heightmap(rgb, h, strength=3.4, spec_strength=0.07, shininess=24.0, ao_strength=0.28)
    return add_film_grain(rgb, 0.018, 1123)


# =============================================================================
# Zone 11: Level 11 — "The Endless City" (Urban Concrete Skyscrapers & Asphalt)
# =============================================================================

def gen_level11_wall() -> np.ndarray:
    """
    Canonical Level 11 Endless City skyscraper office facade:
    100% X&Y periodic 1-story precast concrete & blue-gray reflective curtain-wall windows
    (3 exact stories per 9.54m wall, 2 wide office bays per 4m width!).
    """
    conc = periodic_fbm(S, 16, 16, octaves=4, persistence=0.55, seed=1201)
    weath = periodic_fbm(S, 8, 4, octaves=3, persistence=0.55, seed=1202)
    rgb = hex_rgb(0x889098)[None, None, :] * (0.90 + 0.14 * conc[..., None] - 0.08 * weath[..., None])
    h = 0.76 + 0.08 * conc

    yy, xx = np.mgrid[0:S, 0:S]
    # Horizontal concrete floor spandrel grooves at y=0..10 and y=502..512
    spandrel = (yy < 12) | (yy >= S - 12)
    rgb[spandrel] *= 0.82
    h[spandrel] = 0.50

    # Two wide modern office windows per 4m x 3.18m story (centered at x=128 and x=384, y=256)
    for idx, cx in enumerate((128, 384)):
        wx0, wx1 = cx - 96, cx + 96
        wy0, wy1 = 104, 408
        in_recess = (xx >= wx0 - 8) & (xx <= wx1 + 8) & (yy >= wy0 - 8) & (yy <= wy1 + 8)
        in_frame = (xx >= wx0) & (xx <= wx1) & (yy >= wy0) & (yy <= wy1)
        in_glass = (xx >= wx0 + 8) & (xx <= wx1 - 8) & (yy >= wy0 + 8) & (yy <= wy1 - 8)

        rgb[in_recess] = hex_rgb(0x646c74)
        h[in_recess] = 0.50
        rgb[in_frame] = hex_rgb(0x2c343e)
        h[in_frame] = 0.42

        gx = clamp01((xx - wx0) / max(1.0, float(wx1 - wx0)))
        gy = clamp01((yy - wy0) / max(1.0, float(wy1 - wy0)))
        # Reflective overcast blue-slate skyscraper glass + subtle horizontal office blinds
        sky_refl = lerp_rgb(hex_rgb(0x283a4e)[None, None, :], hex_rgb(0x4b647d)[None, None, :], 1.0 - gy * 0.7)
        diag = np.exp(-(((gx * 0.8 - gy * 0.5 + 0.1) / 0.22) ** 2)) * 0.16
        sky_refl = clamp01(sky_refl + hex_rgb(0x9fb8cf)[None, None, :] * diag[..., None])
        # Subtle office mini-blinds on upper part of alternating window
        if idx == 1:
            blinds = (gy < 0.42) & (((yy // 6) % 2) == 0)
            sky_refl = np.where(blinds[..., None], lerp_rgb(sky_refl, hex_rgb(0x7c8a96)[None, None, :], 0.35), sky_refl)

        rgb[in_glass] = sky_refl[in_glass]
        h[in_glass] = 0.18

        # Aluminum vertical mullion dividing each bay cleanly in half
        mull = in_glass & (np.abs(xx - cx) <= 3)
        rgb[mull] = hex_rgb(0x3a4450)
        h[mull] = 0.42

    rgb = shade_heightmap(rgb, h, light_dir=(-0.30, -0.55, 0.78), strength=3.2, spec_strength=0.10, shininess=30.0, ao_strength=0.26)
    return add_film_grain(rgb, 0.018, 1203)


def gen_level11_floor() -> np.ndarray:
    """Weathered urban city asphalt & concrete street/sidewalk surface (ZERO center crack seam!)."""
    macro = periodic_fbm(S, 4, 4, octaves=4, persistence=0.55, seed=1211)
    agg = periodic_fbm(S, 32, 32, octaves=3, persistence=0.60, seed=1212)
    pebble = periodic_value_noise(S, 64, 64, 1213)
    # Subtle concrete expansion grid (2x2 large street slabs)
    interior, bevel, _, _ = tile_grid_mask(S, 2, 2, grout_px=3.0)

    rgb = hex_rgb(0x52575d)[None, None, :] * (0.86 + 0.18 * macro[..., None] + (agg - 0.5)[..., None] * 0.16)
    # Subtle pale quartz mineral flecks in asphalt
    fleck = smoothstep(0.80, 0.92, pebble)
    rgb = lerp_rgb(rgb, hex_rgb(0x7d838a)[None, None, :], fleck * 0.30)
    rgb = lerp_rgb(hex_rgb(0x34383d)[None, None, :], rgb, interior)

    h = (0.35 + 0.20 * bevel + 0.32 * agg + 0.10 * pebble) * interior
    rgb = shade_heightmap(rgb, h, strength=3.0, spec_strength=0.05, ao_strength=0.24)
    return add_film_grain(rgb, 0.022, 1214)


# =============================================================================
# Zone 12: Level 7 — "Thalassophobia" (Infinite Dark Ocean & Wet Sea-Wall)
# =============================================================================

def gen_level7_wall() -> np.ndarray:
    """100% X&Y periodic dark wet concrete marine sea-wall / flooded pier monolith (ZERO mossy AI sludge!)."""
    interior, bevel, ix, iy = tile_grid_mask(S, 2, 4, grout_px=4.0)
    rng = np.random.default_rng(1301)
    bvar = rng.uniform(-0.04, 0.04, (4, 2)).astype(np.float32)[iy, ix]

    macro = periodic_fbm(S, 4, 4, octaves=5, persistence=0.56, seed=1302)
    grit = periodic_fbm(S, 32, 32, octaves=3, persistence=0.55, seed=1303)
    # Subtle dark oceanic dampness bands (periodic in X & Y)
    wet_band = 0.5 + 0.5 * np.sin(np.linspace(0, 2 * math.pi * 2, S, endpoint=False, dtype=np.float32)[:, None] + macro * 1.4)

    dry_slate = hex_rgb(0x334756)
    wet_navy = hex_rgb(0x162736)
    rgb = lerp_rgb(wet_navy[None, None, :], dry_slate[None, None, :], clamp01(0.45 * macro + 0.45 * wet_band))
    rgb *= (1.0 + bvar[..., None] + (grit - 0.5)[..., None] * 0.12)
    rgb = lerp_rgb(hex_rgb(0x0c1822)[None, None, :], rgb, interior)

    h = (0.30 + 0.35 * bevel + 0.22 * grit) * interior
    rgb = shade_heightmap(rgb, h, strength=3.4, spec_strength=0.14, shininess=34.0, ao_strength=0.26)
    return add_film_grain(rgb, 0.018, 1304)


def gen_level7_floor() -> np.ndarray:
    """100% toroidal deep abyssal ocean water surface with subtle moonlight ripple glints."""
    w1 = periodic_fbm(S, 4, 4, octaves=4, persistence=0.55, seed=1311)
    w2 = periodic_fbm(S, 8, 6, octaves=4, persistence=0.52, seed=1312)
    f1, edge = periodic_worley(S, 6, 6, seed=1313)

    wave = clamp01(0.45 * w1 + 0.35 * w2 + 0.20 * (1.0 - f1))
    abyss = hex_rgb(0x061524)
    crest = hex_rgb(0x143c58)
    rgb = lerp_rgb(abyss[None, None, :], crest[None, None, :], smoothstep(0.25, 0.80, wave))

    # Subtle moonlight specular shimmer along wave ridges
    rgb = shade_heightmap(rgb, wave, light_dir=(-0.25, -0.45, 0.85), strength=4.2, spec_strength=0.16, shininess=38.0, ao_strength=0.16)
    return add_film_grain(rgb, 0.014, 1314)


# =============================================================================
# Zone 13: The End ("O Fim") — Bright Modern Public Library
# =============================================================================

def gen_theend_wall() -> np.ndarray:
    """
    Canonical The End modern public library:
    Warm honey-oak full-height bookshelves (6 crisp shelves, horizontally 100% periodic!)
    filled with realistic varied muted-tone hardcover books + subtle interior shelf depth shadow!
    """
    wg = wood_grain(S, seed=1401, vertical=False, rings=12.0)
    oak_h = lerp_rgb(hex_rgb(0x8c633c)[None, None, :], hex_rgb(0xa87c4e)[None, None, :], wg)
    wg_v = wood_grain(S, seed=1402, vertical=True, rings=14.0)
    oak_v = lerp_rgb(hex_rgb(0x7c5532)[None, None, :], hex_rgb(0x9a6f44)[None, None, :], wg_v)

    # Dark warm interior backing behind books
    rgb = hex_rgb(0x281e17)[None, None, :] * np.ones((S, S, 3), dtype=np.float32)
    h = np.full((S, S), 0.18, dtype=np.float32)

    # 6 equal shelf bays between top cornice (y=24) and bottom plinth (y=480) -> 76px per shelf!
    rng = np.random.default_rng(1403)
    book_palette = [
        0x7a2b2b, 0x2d4868, 0x345941, 0x8a6d36, 0x5c3c61,
        0x9c4e2e, 0x3b4d54, 0x6e543e, 0x454e75, 0x803848,
        0xb3a58c, 0x4e5e4a, 0x2b3648, 0x7d6548,
    ]

    books_im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    books_h_im = Image.new("L", (S, S), 0)
    dr = ImageDraw.Draw(books_im)
    dr_h = ImageDraw.Draw(books_h_im)

    # 2 bookcase bays across 512px (uprights at x=0..10, 246..266, 502..512 -> 100% periodic X!)
    bays = [(10, 246), (266, 502)]
    shelf_ys = [24 + k * 76 for k in range(7)]  # 24, 100, 176, 252, 328, 404, 480

    for row in range(6):
        y_top = shelf_ys[row] + 10
        y_bot = shelf_ys[row + 1]
        for bx0, bx1 in bays:
            x = bx0 + 2
            while x < bx1 - 6:
                # Occasional small realistic gap on shelf
                if rng.random() < 0.055 and x < bx1 - 24:
                    x += int(rng.integers(10, 18))
                    continue
                bw = int(rng.integers(9, 17))
                if x + bw > bx1 - 2:
                    bw = bx1 - 2 - x
                if bw < 6:
                    break
                bh = int(rng.integers(46, 61))
                by0 = y_bot - bh
                hx = book_palette[int(rng.integers(0, len(book_palette)))]
                r, g, b = (hx >> 16) & 255, (hx >> 8) & 255, hx & 255
                # Slight per-book wear variation
                f = float(rng.uniform(0.86, 1.12))
                col = (min(255, int(r * f)), min(255, int(g * f)), min(255, int(b * f)), 255)
                dr.rectangle([x, by0, x + bw - 2, y_bot - 1], fill=col)
                # Subtle dark edge separating adjacent spines
                dr.line([(x + bw - 1, by0), (x + bw - 1, y_bot - 1)], fill=(26, 20, 16, 255), width=1)
                # Subtle gold/cream spine title bands
                if rng.random() < 0.72:
                    ty = by0 + int(bh * rng.uniform(0.18, 0.34))
                    band_c = (212, 192, 146, 220) if rng.random() < 0.6 else (230, 226, 214, 200)
                    dr.rectangle([x + 1, ty, x + bw - 3, ty + 2], fill=band_c)
                    if rng.random() < 0.5:
                        dr.rectangle([x + 1, ty + 5, x + bw - 3, ty + 6], fill=band_c)
                # Height value for book spine relief
                dr_h.rectangle([x + 1, by0 + 1, x + bw - 2, y_bot - 1], fill=int(rng.integers(145, 190)))
                x += bw

    b_arr = np.asarray(books_im, dtype=np.float32) / 255.0
    bh_arr = np.asarray(books_h_im, dtype=np.float32) / 255.0
    rgb = lerp_rgb(rgb, b_arr[..., :3], b_arr[..., 3])
    h = np.where(b_arr[..., 3] > 0.5, 0.35 + 0.35 * bh_arr, h)

    yy, xx = np.mgrid[0:S, 0:S]
    # Soft cast shadow from each shelf board onto top of books below it
    for sy in shelf_ys[:-1]:
        sh = (yy >= sy + 10) & (yy < sy + 24)
        fade = clamp01(1.0 - (yy - (sy + 10)) / 14.0) * 0.42
        rgb = np.where(sh[..., None], rgb * (1.0 - fade)[..., None], rgb)

    # Horizontal oak shelf boards
    in_shelf = np.zeros((S, S), dtype=bool)
    for sy in shelf_ys:
        in_shelf |= (yy >= sy) & (yy < sy + 10)
    rgb = np.where(in_shelf[..., None], oak_h, rgb)
    h = np.where(in_shelf, 0.84, h)

    # Vertical oak uprights (100% periodic at x=0..10, 246..266, 502..512)
    in_upright = (xx < 10) | ((xx >= 246) & (xx < 266)) | (xx >= 502)
    rgb = np.where(in_upright[..., None], oak_v, rgb)
    h = np.where(in_upright, 0.88, h)

    # Top oak cornice & bottom oak plinth
    in_top = yy < 24
    in_bot = yy >= 480
    rgb = np.where((in_top | in_bot)[..., None], oak_h * 0.92, rgb)
    h = np.where(in_top | in_bot, 0.90, h)

    rgb = shade_heightmap(rgb, h, light_dir=(-0.25, -0.55, 0.80), strength=3.0, spec_strength=0.06, ao_strength=0.26)
    return add_film_grain(rgb, 0.016, 1404)


def gen_theend_floor() -> np.ndarray:
    """Modern bright public library 4x4 oatmeal-beige commercial carpet tiles (quarter-turn nap)."""
    n = 4
    interior, bevel, ix, iy = tile_grid_mask(S, n, n, grout_px=2.0)
    checker = ((ix + iy) % 2).astype(np.float32)

    h_a = carpet_height(S, seed=1411, freq_x=32, freq_y=16, rib=0.20)
    h_b = np.rot90(h_a)
    h = np.where(checker > 0.5, h_b, h_a)

    col_a = hex_rgb(0xb5ab9b)
    col_b = hex_rgb(0xaca292)
    rgb = lerp_rgb(col_a[None, None, :], col_b[None, None, :], checker)
    rgb *= (0.94 + 0.12 * h[..., None])
    rgb = lerp_rgb(hex_rgb(0x948b7c)[None, None, :], rgb, interior)

    rgb = shade_heightmap(rgb, 0.35 + 0.45 * h * interior, strength=1.6, spec_strength=0.02, ao_strength=0.12)
    return add_film_grain(rgb, 0.014, 1412)


def gen_theend_ceiling() -> np.ndarray:
    """Clean bright modern library 4x4 acoustic drop ceiling with PIXEL-PERFECT CENTERED 2x2 LED panel."""
    rgb, h = drop_ceiling_base(tile_hex=0xeceae3, tbar_hex=0xb4b2aa, grid_n=4, seed=1421, stipple_amp=0.07)
    rgb, h = add_centered_troffer(
        rgb, h, x0=128, y0=128, x1=384, y1=384,
        glow_hex=0xfffef8, frame_hex=0xa09e96, bloom_radius=24.0, bloom_strength=0.22, prismatic=True,
    )
    rgb = shade_heightmap(rgb, h, strength=2.0, spec_strength=0.04, ao_strength=0.18)
    return add_film_grain(rgb, 0.014, 1422)


# =============================================================================
# ZONE 14: NÍVEL 9 — OS SUBÚRBIOS NOTURNOS (Darkened Suburbs, 13 Angels)
# =============================================================================

def gen_level9_wall() -> np.ndarray:
    """Midnight suburban house clapboard siding with glowing amber bedroom windows."""
    yy, xx = np.mgrid[0:S, 0:S]
    n = periodic_fbm(S, 8, 8, octaves=4, seed=1501)
    # Horizontal wooden clapboard siding planks
    plank_phase = (yy % 24) / 24.0
    h = 0.45 + 0.35 * plank_phase + 0.08 * n
    rgb = lerp_rgb(hex_rgb(0x1b2330), hex_rgb(0x2d384a), plank_phase * 0.65 + n * 0.35)

    # Dark concrete/brick foundation skirt at bottom (y >= 444)
    skirt = yy >= 444
    brick_x = ((xx + (yy // 16) * 24) % 48) < 3
    brick_y = (yy % 16) < 2
    mortar = skirt & (brick_x | brick_y)
    rgb = np.where(skirt[..., None], lerp_rgb(hex_rgb(0x1e2026), hex_rgb(0x30333c), n), rgb)
    rgb = np.where(mortar[..., None], hex_rgb(0x13151a), rgb)
    h = np.where(skirt, np.where(mortar, 0.2, 0.62), h)

    # Roof eaves trim at top (y < 26)
    eave = yy < 26
    rgb = np.where(eave[..., None], hex_rgb(0x141a24), rgb)
    h = np.where(eave, 0.85, h)

    # Two warm amber bedside/bedroom windows with white frames & eerie curtain silhouettes
    for wx0, wx1, wy0, wy1, lit in [(64, 212, 92, 290, True), (300, 448, 92, 290, False)]:
        frame = (xx >= wx0 - 12) & (xx < wx1 + 12) & (yy >= wy0 - 12) & (yy < wy1 + 16)
        pane = (xx >= wx0) & (xx < wx1) & (yy >= wy0) & (yy < wy1)
        rgb = np.where(frame[..., None], hex_rgb(0x7c8594), rgb)
        h = np.where(frame, 0.78, h)
        if lit:
            # Soft warm amber bedside lamp glow + vertical curtain folds
            u = clamp01((xx - wx0) / max(1, wx1 - wx0))
            v = clamp01((yy - wy0) / max(1, wy1 - wy0))
            glow = np.exp(-((u - 0.5) ** 2 * 3.0 + (v - 0.55) ** 2 * 2.5))
            curtain = (u < 0.24) | (u > 0.76)
            win_col = lerp_rgb(hex_rgb(0x523718), hex_rgb(0xf6c46d), clamp01(glow * 0.95 + 0.12))
            win_col = np.where(curtain[..., None], win_col * 0.52, win_col)
        else:
            # Dim moonlight-blue dark bedroom window
            v = clamp01((yy - wy0) / max(1, wy1 - wy0))
            win_col = lerp_rgb(hex_rgb(0x0b1220), hex_rgb(0x1f2e45), (1.0 - v) * 0.7 + n * 0.2)
        rgb = np.where(pane[..., None], win_col, rgb)
        h = np.where(pane, 0.25, h)
        # Window mullions (crossbar)
        mx = (wx0 + wx1) // 2
        my = (wy0 + wy1) // 2
        mull = pane & ((np.abs(xx - mx) < 4) | (np.abs(yy - my) < 4))
        rgb = np.where(mull[..., None], hex_rgb(0x5b6370), rgb)
        h = np.where(mull, 0.72, h)

    rgb = shade_heightmap(rgb, h, strength=2.6, spec_strength=0.05, ao_strength=0.22)
    return add_film_grain(rgb, 0.018, 1502)


def gen_level9_floor() -> np.ndarray:
    """Wet midnight suburban asphalt with subtle aggregate grain & damp puddle reflections."""
    grain = periodic_fbm(S, 32, 32, octaves=4, persistence=0.58, seed=1511)
    puddle = periodic_fbm(S, 4, 4, octaves=3, persistence=0.5, seed=1512)
    f1, edge = periodic_worley(S, 8, 8, seed=1513)
    crack = smoothstep(0.05, 0.0, edge) * 0.45
    wet = smoothstep(0.56, 0.74, puddle)
    rgb = lerp_rgb(hex_rgb(0x1a1e26), hex_rgb(0x2c323e), grain)
    # Cool sodium/moonlight reflection in damp patches
    rgb = lerp_rgb(rgb, hex_rgb(0x3a485e), wet * 0.42)
    rgb *= (1.0 - crack * 0.45)[..., None]
    h = clamp01(0.5 + grain * 0.35 - crack * 0.3 - wet * 0.2)
    rgb = shade_heightmap(rgb, h, strength=2.4, spec_strength=0.14, shininess=28.0, ao_strength=0.2)
    return add_film_grain(rgb, 0.016, 1514)


# =============================================================================
# ZONE 15: NÍVEL 33 — O SHOPPING INFINITO (The Infinite Mall, Burning Memory)
# =============================================================================

def gen_level33_wall() -> np.ndarray:
    """Faded 1980s sepia dead-mall storefront facade with brass trim & dusty glass bay."""
    yy, xx = np.mgrid[0:S, 0:S]
    plaster = periodic_fbm(S, 12, 12, octaves=4, seed=1601)
    stain = periodic_fbm(S, 4, 4, octaves=3, seed=1602)
    # Warm faded cream-sepia mall stucco upper fascia
    rgb = lerp_rgb(hex_rgb(0xc8b596), hex_rgb(0xe0cfa8), plaster * 0.7 + 0.15)
    rgb = lerp_rgb(rgb, hex_rgb(0x8e7758), smoothstep(0.58, 0.85, stain) * 0.38)
    h = 0.55 + plaster * 0.12

    # Vintage dusty teal-terracotta 80s accent stripe band (y: 120..152)
    band1 = (yy >= 118) & (yy < 138)
    band2 = (yy >= 138) & (yy < 154)
    rgb = np.where(band1[..., None], hex_rgb(0x9a644e), rgb)
    rgb = np.where(band2[..., None], hex_rgb(0x557574), rgb)
    h = np.where(band1 | band2, 0.68, h)

    # Tarnished brass signboard cornice (y: 154..170)
    brass = (yy >= 154) & (yy < 170)
    rgb = np.where(brass[..., None], lerp_rgb(hex_rgb(0x8b6c3a), hex_rgb(0xc9a35d), plaster), rgb)
    h = np.where(brass, 0.82, h)

    # Shuttered dark glass storefront bay (y: 170..456, leaving vertical pilasters at edges)
    bay = (yy >= 170) & (yy < 456) & (xx >= 28) & (xx < S - 28)
    slat = ((yy % 14) < 3) & bay
    glass_grad = clamp01((yy - 170) / 286.0)
    shutter_col = lerp_rgb(hex_rgb(0x3a3228), hex_rgb(0x5a4c3b), (1.0 - glass_grad) * 0.55 + plaster * 0.3)
    rgb = np.where(bay[..., None], shutter_col, rgb)
    rgb = np.where(slat[..., None], hex_rgb(0x262018), rgb)
    h = np.where(bay, np.where(slat, 0.22, 0.42), h)

    # Vertical brass mullions dividing shopfront into 3 bays
    for mx in (28, 180, 332, S - 28):
        post = (yy >= 170) & (yy < 456) & (np.abs(xx - mx) < 7)
        rgb = np.where(post[..., None], hex_rgb(0x9f7e45), rgb)
        h = np.where(post, 0.8, h)

    # Marble baseboard at bottom (y >= 456)
    base = yy >= 456
    rgb = np.where(base[..., None], lerp_rgb(hex_rgb(0x695a49), hex_rgb(0x85735d), plaster), rgb)
    h = np.where(base, 0.72, h)

    rgb = shade_heightmap(rgb, h, strength=2.4, spec_strength=0.07, ao_strength=0.22)
    return add_film_grain(rgb, 0.015, 1603)


def gen_level33_floor() -> np.ndarray:
    """Nostalgic 1980s shopping mall cream & dusty-terracotta terrazzo tile grid."""
    yy, xx = np.mgrid[0:S, 0:S]
    tile = 128
    gx = xx % tile
    gy = yy % tile
    grout = (gx < 2) | (gx >= tile - 2) | (gy < 2) | (gy >= tile - 2)
    checker = ((xx // tile) + (yy // tile)) % 2 == 0
    speck = periodic_fbm(S, 48, 48, octaves=3, seed=1611)
    broad = periodic_fbm(S, 6, 6, octaves=3, seed=1612)
    # Diamond inlay accent inside alternating tiles
    dx = np.abs(gx - tile * 0.5)
    dy = np.abs(gy - tile * 0.5)
    diamond = (dx + dy) < 22
    cream = lerp_rgb(hex_rgb(0xd4c2a3), hex_rgb(0xe7d8bc), broad * 0.6 + speck * 0.4)
    rose = lerp_rgb(hex_rgb(0xbfa084), hex_rgb(0xd2b396), broad * 0.6 + speck * 0.4)
    rgb = np.where(checker[..., None], cream, rose)
    rgb = np.where(diamond[..., None], hex_rgb(0x7c8b85), rgb)
    rgb = np.where(grout[..., None], hex_rgb(0x6b5c4a), rgb)
    h = np.where(grout, 0.25, 0.65 + speck * 0.08)
    rgb = shade_heightmap(rgb, h, strength=2.0, spec_strength=0.14, shininess=26.0, ao_strength=0.18)
    return add_film_grain(rgb, 0.014, 1613)


def gen_level33_ceiling() -> np.ndarray:
    """Sepia mall coffered ceiling with centered warm nostalgic skylight atrium panel."""
    rgb, h = drop_ceiling_base(tile_hex=0xd9cbb1, tbar_hex=0x8d7a5e, grid_n=4, seed=1621, stipple_amp=0.08)
    rgb, h = add_centered_troffer(
        rgb, h, x0=112, y0=112, x1=400, y1=400,
        glow_hex=0xfce8bd, frame_hex=0x9a7d4a, bloom_radius=28.0, bloom_strength=0.28, prismatic=True,
    )
    rgb = shade_heightmap(rgb, h, strength=2.2, spec_strength=0.05, ao_strength=0.2)
    return add_film_grain(rgb, 0.015, 1622)


# =============================================================================
# ZONE 16: NÍVEL 150 — A ESTUFA SOLAR (The Sunlit Conservatory, Living in Sunlight)
# =============================================================================

def gen_level150_wall() -> np.ndarray:
    """Blindingly sunlit Victorian botanical glasshouse wall with ivory wrought-iron mullions."""
    yy, xx = np.mgrid[0:S, 0:S]
    n = periodic_fbm(S, 10, 10, octaves=4, seed=1701)
    moss = periodic_fbm(S, 6, 6, octaves=4, seed=1702)

    # Golden sun-drenched greenhouse glass background
    v_grad = clamp01(yy / float(S))
    glass = lerp_rgb(hex_rgb(0xfff5c0), hex_rgb(0xd8e5b8), v_grad * 0.72 + n * 0.2)
    # Soft sunlit leaf silhouettes behind condensation glass
    foliage = smoothstep(0.55, 0.78, moss) * ((yy > 90) & (yy < 395)).astype(np.float32)
    rgb = lerp_rgb(glass, hex_rgb(0x7ca352), foliage * 0.48)
    h = 0.32 + n * 0.06

    # Weathered ivory wrought-iron greenhouse frame grid (3 panes across, 3 tiers high)
    mull_x = (xx < 14) | (xx >= S - 14) | (np.abs(xx - 170) < 7) | (np.abs(xx - 342) < 7)
    mull_y = (yy < 18) | (np.abs(yy - 132) < 8) | (np.abs(yy - 266) < 7) | (np.abs(yy - 388) < 10)
    iron = mull_x | mull_y
    iron_col = lerp_rgb(hex_rgb(0xe8e4d3), hex_rgb(0xfaf8ee), n)
    rgb = np.where(iron[..., None], iron_col, rgb)
    h = np.where(iron, 0.82, h)

    # Sunlit mossy limestone plinth at bottom (y >= 394)
    plinth = yy >= 394
    stone_x = ((xx + (yy // 32) * 32) % 64) < 3
    stone_y = (yy % 32) < 3
    seam = plinth & (stone_x | stone_y)
    stone_col = lerp_rgb(hex_rgb(0xc8c0a6), hex_rgb(0xe2dbc2), n)
    moss_patch = plinth & (moss > 0.62)
    stone_col = np.where(moss_patch[..., None], lerp_rgb(stone_col, hex_rgb(0x6b8e3e), 0.55), stone_col)
    rgb = np.where(plinth[..., None], stone_col, rgb)
    rgb = np.where(seam[..., None], hex_rgb(0x88816c), rgb)
    h = np.where(plinth, np.where(seam, 0.28, 0.72 + n * 0.08), h)

    rgb = shade_heightmap(rgb, h, strength=2.2, spec_strength=0.1, ao_strength=0.18)
    return add_film_grain(rgb, 0.013, 1703)


def gen_level150_floor() -> np.ndarray:
    """Sun-drenched checkerboard ivory limestone & mossy sage conservatory flagstones."""
    yy, xx = np.mgrid[0:S, 0:S]
    tile = 128
    gx = xx % tile
    gy = yy % tile
    grout = (gx < 3) | (gx >= tile - 3) | (gy < 3) | (gy >= tile - 3)
    checker = ((xx // tile) + (yy // tile)) % 2 == 0
    stone = periodic_fbm(S, 16, 16, octaves=4, seed=1711)
    moss = periodic_fbm(S, 8, 8, octaves=3, seed=1712)
    ivory = lerp_rgb(hex_rgb(0xe6dec2), hex_rgb(0xf8f0d4), stone)
    sage = lerp_rgb(hex_rgb(0x9cb376), hex_rgb(0xb8cc8c), stone)
    rgb = np.where(checker[..., None], ivory, sage)
    # Sunlit moss creeping along stone joints
    near_joint = (gx < 8) | (gx >= tile - 8) | (gy < 8) | (gy >= tile - 8)
    moss_seam = grout | (near_joint & (moss > 0.56))
    rgb = np.where(grout[..., None], hex_rgb(0x5c6b3a), rgb)
    rgb = np.where((moss_seam & ~grout)[..., None], lerp_rgb(rgb, hex_rgb(0x6f8c3c), 0.52), rgb)
    h = np.where(grout, 0.22, 0.68 + stone * 0.1)
    rgb = shade_heightmap(rgb, h, strength=2.2, spec_strength=0.1, ao_strength=0.2)
    return add_film_grain(rgb, 0.014, 1713)


# =============================================================================
# Registry, Export, Seam/Centering Verification & Contact Sheet
# =============================================================================

# (filename, generator_fn, wrap_y_periodic, check_ceiling_center)
TEXTURES = [
    ("level0_wall.jpg", gen_level0_wall, False, False),
    ("level0_floor.jpg", gen_level0_floor, True, False),
    ("level0_ceiling.jpg", gen_level0_ceiling, True, True),

    ("level1_wall.jpg", gen_level1_wall, True, False),
    ("level1_floor.jpg", gen_level1_floor, True, False),
    ("level1_ceiling.jpg", gen_level1_ceiling, True, True),

    ("level974_wall.jpg", gen_level974_wall, False, False),
    ("level974_floor.jpg", gen_level974_floor, True, False),
    ("level974_ceiling.jpg", gen_level974_ceiling, True, True),

    ("pool_wall.jpg", gen_pool_wall, True, False),
    ("pool_floor.jpg", gen_pool_floor, True, False),
    ("pool_ceiling.jpg", gen_pool_ceiling, True, True),

    ("levelfun_wall.jpg", gen_levelfun_wall, False, False),
    ("levelfun_floor.jpg", gen_levelfun_floor, True, False),
    ("levelfun_ceiling.jpg", gen_levelfun_ceiling, True, True),

    ("levelrun_wall.jpg", gen_levelrun_wall, False, False),
    ("levelrun_floor.jpg", gen_levelrun_floor, True, False),
    ("levelrun_ceiling.jpg", gen_levelrun_ceiling, True, True),

    ("level94_wall.jpg", gen_level94_wall, False, False),
    ("level94_floor.jpg", gen_level94_floor, True, False),

    ("level3999_wall.jpg", gen_level3999_wall, True, False),
    ("level3999_floor.jpg", gen_level3999_floor, True, False),
    ("level3999_ceiling.jpg", gen_level3999_ceiling, True, True),

    ("level188_wall.jpg", gen_level188_wall, True, False),
    ("level188_floor.jpg", gen_level188_floor, True, False),

    ("level4_wall.jpg", gen_level4_wall, False, False),
    ("level4_floor.jpg", gen_level4_floor, True, False),
    ("level4_ceiling.jpg", gen_level4_ceiling, True, True),

    ("level5_wall.jpg", gen_level5_wall, False, False),
    ("level5_floor.jpg", gen_level5_floor, True, False),
    ("level5_ceiling.jpg", gen_level5_ceiling, True, True),

    ("level11_wall.jpg", gen_level11_wall, True, False),
    ("level11_floor.jpg", gen_level11_floor, True, False),

    ("level7_wall.jpg", gen_level7_wall, True, False),
    ("level7_floor.jpg", gen_level7_floor, True, False),

    ("theend_wall.jpg", gen_theend_wall, False, False),
    ("theend_floor.jpg", gen_theend_floor, True, False),
    ("theend_ceiling.jpg", gen_theend_ceiling, True, True),

    ("level9_wall.jpg", gen_level9_wall, False, False),
    ("level9_floor.jpg", gen_level9_floor, True, False),

    ("level33_wall.jpg", gen_level33_wall, False, False),
    ("level33_floor.jpg", gen_level33_floor, True, False),
    ("level33_ceiling.jpg", gen_level33_ceiling, True, True),

    ("level150_wall.jpg", gen_level150_wall, False, False),
    ("level150_floor.jpg", gen_level150_floor, True, False),
]


def main() -> None:
    os.makedirs(OUT_DIR, exist_ok=True)
    max_x_seam = 0.0
    max_y_seam = 0.0
    max_center_err = 0.0

    for fname, fn, wrap_y, check_center in TEXTURES:
        arr = clamp01(fn())
        im_hi = Image.fromarray((arr * 255.0 + 0.5).astype(np.uint8), mode="RGB")
        im_out = im_hi.resize((OUT_SIZE, OUT_SIZE), Image.Resampling.LANCZOS)
        out_path = os.path.join(OUT_DIR, fname)
        im_out.save(out_path, format="JPEG", quality=95, subsampling=0)

        # Verify seam continuity & centering on final saved image
        check = np.asarray(im_out, dtype=np.float32)
        seam_x = float(np.mean(np.abs(check[:, 0] - check[:, -1])))
        seam_y = float(np.mean(np.abs(check[0, :] - check[-1, :]))) if wrap_y else 0.0
        max_x_seam = max(max_x_seam, seam_x)
        max_y_seam = max(max_y_seam, seam_y)

        center_info = ""
        if check_center:
            lum = 0.299 * check[..., 0] + 0.587 * check[..., 1] + 0.114 * check[..., 2]
            hi = np.maximum(0.0, lum - np.percentile(lum, 80))
            tot = float(np.sum(hi)) + 1e-6
            yy, xx = np.mgrid[0:OUT_SIZE, 0:OUT_SIZE]
            cx = float(np.sum(xx * hi) / tot)
            cy = float(np.sum(yy * hi) / tot)
            err = math.hypot(cx - 127.5, cy - 127.5)
            max_center_err = max(max_center_err, err)
            center_info = f" | center=({cx:5.1f},{cy:5.1f}) err={err:.2f}px"

        print(f"OK  {fname:24s} | seamX={seam_x:4.2f} seamY={seam_y:4.2f}{center_info}")

    print("-" * 72)
    print(f"Generated {len(TEXTURES)} textures -> {OUT_DIR}")
    print(f"Max seamX={max_x_seam:.2f} | Max periodic seamY={max_y_seam:.2f} | Max ceiling center err={max_center_err:.2f}px")


if __name__ == "__main__":
    main()
