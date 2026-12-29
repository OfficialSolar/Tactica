#!/usr/bin/env python3
"""Regenerate Tactica brand icons (PWA, Tauri desktop/mobile, and NSIS BMPs).

Sources `public/icon.svg` via `rsvg-convert` so SVG filter effects (such as the
neon-glow `feGaussianBlur`) are rasterized accurately. Uses `@tauri-apps/cli`
for the `src-tauri/icons/**` suite, then ensures crisp iOS full-bleed icons,
multi-size RGBA `icon.ico`, and exact 24-bit uncompressed BI_RGB NSIS BMPs.
"""

from __future__ import annotations

import json
import math
import shutil
import struct
import subprocess
import tempfile
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

REPO_ROOT = Path(__file__).resolve().parent.parent
SVG_PATH = REPO_ROOT / "public" / "icon.svg"
PUBLIC_DIR = REPO_ROOT / "public"
TAURI_ICONS_DIR = REPO_ROOT / "src-tauri" / "icons"
NSIS_DIR = REPO_ROOT / "src-tauri" / "nsis"

# Exact brand palette
BG_DARK_HEX = "#08130D"
BG_DARK_RGB = (8, 19, 13)
SLATE_TOP_RGB = (14, 17, 22)     # #0E1116
SLATE_BOT_RGB = (22, 27, 34)     # #161B22
EMERALD_RGB = (16, 185, 129)     # #10B981
EMERALD_GLOW_RGB = (22, 159, 71) # #169F47
NEON_RGB = (77, 252, 153)        # #4DFC99
DIVIDER_RGB = (38, 44, 54)       # #262C36
TEXT_PRIMARY_RGB = (240, 243, 247)  # #F0F3F7
TEXT_MUTED_RGB = (139, 148, 158)    # #8B949E

# Visual center and bounds of the split-rook paths in public/icon.svg (512x512 space)
SVG_VIEWBOX = 512.0
ROOK_CENTER_512 = (260.0, 255.5)

FONT_BOLD_CANDIDATES = [
    "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
]
FONT_REG_CANDIDATES = [
    "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
]


def find_font(candidates: list[str], size: int) -> ImageFont.FreeTypeFont:
    for path in candidates:
        if Path(path).is_file():
            return ImageFont.truetype(path, size=size)
    raise FileNotFoundError(f"No suitable TTF font found in: {candidates}")


def render_svg_png(svg_path: Path, out_path: Path, size: int) -> Image.Image:
    rsvg = shutil.which("rsvg-convert")
    if not rsvg:
        raise RuntimeError(
            "rsvg-convert is required to render public/icon.svg with SVG filters. "
            "Install it with: sudo apt-get install -y librsvg2-bin"
        )
    subprocess.run(
        [rsvg, "-w", str(size), "-h", str(size), str(svg_path), "-o", str(out_path)],
        check=True,
    )
    return Image.open(out_path).convert("RGBA")


def crop_zoomed_square(
    src_rgba: Image.Image,
    out_size: int,
    zoom: float,
    center_512: tuple[float, float] = ROOK_CENTER_512,
) -> Image.Image:
    """Crop a square centered on the rook in 512-space and resize with LANCZOS."""
    if zoom <= 1.0:
        # Full viewBox; shift gently toward exact visual center if desired? Keep exact SVG framing.
        return src_rgba.resize((out_size, out_size), Image.Resampling.LANCZOS)

    scale = src_rgba.width / SVG_VIEWBOX
    half = (SVG_VIEWBOX / 2.0) / zoom
    cx, cy = center_512

    left = max(0.0, cx - half)
    top = max(0.0, cy - half)
    right = min(SVG_VIEWBOX, cx + half)
    bottom = min(SVG_VIEWBOX, cy + half)

    # Maintain exact square bounds inside the viewBox
    side = min(right - left, bottom - top)
    cx_clamped = max(side / 2.0, min(SVG_VIEWBOX - side / 2.0, cx))
    cy_clamped = max(side / 2.0, min(SVG_VIEWBOX - side / 2.0, cy))

    box = (
        round((cx_clamped - side / 2.0) * scale),
        round((cy_clamped - side / 2.0) * scale),
        round((cx_clamped + side / 2.0) * scale),
        round((cy_clamped + side / 2.0) * scale),
    )
    return src_rgba.crop(box).resize((out_size, out_size), Image.Resampling.LANCZOS)


def make_squircle_icon(
    square_rgba: Image.Image,
    out_size: int,
    radius_ratio: float = 0.22,
    border_alpha: int = 56,
    border_width_ratio: float = 0.014,
) -> Image.Image:
    """Apply an anti-aliased rounded-rect mask and subtle emerald rim border."""
    ss = 4
    hi = out_size * ss
    radius = round(hi * radius_ratio)

    base = square_rgba.resize((hi, hi), Image.Resampling.LANCZOS).convert("RGBA")

    # Outer alpha mask
    mask = Image.new("L", (hi, hi), 0)
    mdraw = ImageDraw.Draw(mask)
    mdraw.rounded_rectangle((0, 0, hi - 1, hi - 1), radius=radius, fill=255)

    # Subtle inner emerald border so dark #08130D reads cleanly on dark surfaces
    if border_alpha > 0 and border_width_ratio > 0:
        bw = max(ss, round(hi * border_width_ratio))
        inset = bw // 2
        overlay = Image.new("RGBA", (hi, hi), (0, 0, 0, 0))
        odraw = ImageDraw.Draw(overlay)
        odraw.rounded_rectangle(
            (inset, inset, hi - 1 - inset, hi - 1 - inset),
            radius=max(1, radius - inset),
            outline=(*NEON_RGB, border_alpha),
            width=bw,
        )
        base = Image.alpha_composite(base, overlay)

    out = Image.new("RGBA", (hi, hi), (0, 0, 0, 0))
    out.paste(base, (0, 0), mask)
    return out.resize((out_size, out_size), Image.Resampling.LANCZOS)


def make_circle_icon(
    square_rgba: Image.Image,
    out_size: int,
    border_alpha: int = 56,
    border_width_ratio: float = 0.014,
) -> Image.Image:
    """Apply an anti-aliased circular mask and subtle emerald rim border."""
    ss = 4
    hi = out_size * ss
    base = square_rgba.resize((hi, hi), Image.Resampling.LANCZOS).convert("RGBA")

    mask = Image.new("L", (hi, hi), 0)
    mdraw = ImageDraw.Draw(mask)
    mdraw.ellipse((0, 0, hi - 1, hi - 1), fill=255)

    if border_alpha > 0 and border_width_ratio > 0:
        bw = max(ss, round(hi * border_width_ratio))
        inset = bw // 2
        overlay = Image.new("RGBA", (hi, hi), (0, 0, 0, 0))
        odraw = ImageDraw.Draw(overlay)
        odraw.ellipse(
            (inset, inset, hi - 1 - inset, hi - 1 - inset),
            outline=(*NEON_RGB, border_alpha),
            width=bw,
        )
        base = Image.alpha_composite(base, overlay)

    out = Image.new("RGBA", (hi, hi), (0, 0, 0, 0))
    out.paste(base, (0, 0), mask)
    return out.resize((out_size, out_size), Image.Resampling.LANCZOS)


def save_bmp_24_birgb(img: Image.Image, path: Path) -> None:
    """Write an uncompressed 24-bit BI_RGB Windows BMP (bottom-up, positive height)."""
    rgb = img.convert("RGB")
    w, h = rgb.size
    row_bytes = w * 3
    pad = (4 - (row_bytes % 4)) % 4
    stride = row_bytes + pad
    img_size = stride * h
    file_size = 54 + img_size

    raw = bytearray(img_size)
    pixels = rgb.load()
    for y in range(h):
        src_y = h - 1 - y  # bottom-up BMP scanline order
        dst_off = y * stride
        for x in range(w):
            r, g, b = pixels[x, src_y]
            p = dst_off + x * 3
            raw[p] = b
            raw[p + 1] = g
            raw[p + 2] = r

    # BITMAPFILEHEADER (14 bytes) + BITMAPINFOHEADER (40 bytes)
    bf = struct.pack("<2sIHHI", b"BM", file_size, 0, 0, 54)
    bi = struct.pack(
        "<IiiHHIIiiII",
        40,        # biSize
        w,         # biWidth
        h,         # biHeight (positive = bottom-up)
        1,         # biPlanes
        24,        # biBitCount
        0,         # biCompression = BI_RGB
        img_size,  # biSizeImage
        2835,      # biXPelsPerMeter (~72 DPI)
        2835,      # biYPelsPerMeter (~72 DPI)
        0,         # biClrUsed
        0,         # biClrImportant
    )
    path.write_bytes(bf + bi + bytes(raw))


def lerp_rgb(c1: tuple[int, int, int], c2: tuple[int, int, int], t: float) -> tuple[int, int, int]:
    t = max(0.0, min(1.0, t))
    return (
        round(c1[0] + (c2[0] - c1[0]) * t),
        round(c1[1] + (c2[1] - c1[1]) * t),
        round(c1[2] + (c2[2] - c1[2]) * t),
    )


def add_radial_glow(
    canvas_rgba: Image.Image,
    cx: float,
    cy: float,
    radius: float,
    color_rgb: tuple[int, int, int],
    max_alpha: float,
) -> Image.Image:
    w, h = canvas_rgba.size
    glow = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    px = glow.load()
    r2 = radius * radius
    x0 = max(0, int(cx - radius))
    x1 = min(w, int(math.ceil(cx + radius)))
    y0 = max(0, int(cy - radius))
    y1 = min(h, int(math.ceil(cy + radius)))
    for y in range(y0, y1):
        dy = y - cy
        dy2 = dy * dy
        for x in range(x0, x1):
            dx = x - cx
            d2 = dx * dx + dy2
            if d2 < r2:
                t = 1.0 - math.sqrt(d2) / radius
                a = round(255 * max_alpha * (t * t))
                if a > 0:
                    px[x, y] = (*color_rgb, a)
    return Image.alpha_composite(canvas_rgba, glow)


def generate_nsis_sidebar(emblem_master: Image.Image, out_path: Path) -> None:
    """Generate 164x314 24-bit BI_RGB NSIS sidebar BMP."""
    w, h = 164, 314
    img = Image.new("RGBA", (w, h), (*SLATE_TOP_RGB, 255))
    px = img.load()

    # Dark slate vertical gradient (#0E1116 -> #161B22)
    for y in range(h):
        c = lerp_rgb(SLATE_TOP_RGB, SLATE_BOT_RGB, y / (h - 1))
        for x in range(w):
            px[x, y] = (*c, 255)

    # Subtle chess checkerboard fade near top and bottom
    sq = 20
    checker = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    cpx = checker.load()
    for y in range(h):
        top_fade = max(0.0, 1.0 - y / 78.0)
        bot_fade = max(0.0, (y - (h - 92)) / 92.0)
        strength = max(top_fade * 0.55, bot_fade * 0.72)
        if strength <= 0.0:
            continue
        for x in range(w):
            if ((x // sq) + (y // sq)) % 2 == 0:
                a = round(34 * strength)
                cpx[x, y] = (16, 52, 34, a)
    img = Image.alpha_composite(img, checker)

    # Subtle emerald glow behind emblem
    emblem_size = 76
    emblem_cx = w / 2.0
    emblem_y = 66
    emblem_cy = emblem_y + emblem_size / 2.0
    img = add_radial_glow(img, emblem_cx, emblem_cy, radius=74, color_rgb=EMERALD_GLOW_RGB, max_alpha=0.22)
    img = add_radial_glow(img, emblem_cx, emblem_cy, radius=46, color_rgb=EMERALD_RGB, max_alpha=0.12)

    # Soft shadow under the emblem
    shadow = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    sdraw = ImageDraw.Draw(shadow)
    ex = round((w - emblem_size) / 2)
    sdraw.rounded_rectangle(
        (ex, emblem_y + 3, ex + emblem_size, emblem_y + emblem_size + 3),
        radius=round(emblem_size * 0.22),
        fill=(0, 0, 0, 120),
    )
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=5))
    img = Image.alpha_composite(img, shadow)

    # Rounded emerald split-rook emblem
    emblem = make_squircle_icon(
        emblem_master,
        out_size=emblem_size,
        radius_ratio=0.22,
        border_alpha=72,
        border_width_ratio=0.018,
    )
    img.alpha_composite(emblem, dest=(ex, emblem_y))

    # Supersampled text + accent rule for razor-sharp edges
    ss = 4
    text_layer = Image.new("RGBA", (w * ss, h * ss), (0, 0, 0, 0))
    tdraw = ImageDraw.Draw(text_layer)

    # "Tactica" wordmark
    font_title = find_font(FONT_BOLD_CANDIDATES, 26 * ss)
    title_text = "Tactica"
    tb = tdraw.textbbox((0, 0), title_text, font=font_title)
    tw = tb[2] - tb[0]
    tx = (w * ss - tw) / 2.0 - tb[0]
    ty = 166 * ss - tb[1]
    tdraw.text((tx, ty), title_text, font=font_title, fill=(*TEXT_PRIMARY_RGB, 255))

    # #10B981 horizontal accent rule
    rule_w = 32 * ss
    rule_h = 2 * ss
    rule_x0 = (w * ss - rule_w) / 2.0
    rule_y0 = 199 * ss
    tdraw.rounded_rectangle(
        (rule_x0, rule_y0, rule_x0 + rule_w, rule_y0 + rule_h),
        radius=rule_h // 2,
        fill=(*EMERALD_RGB, 255),
    )

    # "OFFLINE CHESS" tracked uppercase subtitle
    font_sub = find_font(FONT_REG_CANDIDATES, 9 * ss)
    subtitle = "OFFLINE CHESS"
    tracking = round(1.8 * ss)
    glyph_widths = [tdraw.textlength(ch, font=font_sub) for ch in subtitle]
    total_sub_w = sum(glyph_widths) + tracking * (len(subtitle) - 1)
    sx = (w * ss - total_sub_w) / 2.0
    sy = 212 * ss
    for ch, gw in zip(subtitle, glyph_widths):
        tdraw.text((sx, sy), ch, font=font_sub, fill=(*TEXT_MUTED_RGB, 255))
        sx += gw + tracking

    text_down = text_layer.resize((w, h), Image.Resampling.LANCZOS)
    img = Image.alpha_composite(img, text_down)

    # 2px #10B981 top bar & 1px #262C36 right divider
    draw = ImageDraw.Draw(img)
    draw.rectangle((0, 0, w - 1, 1), fill=(*EMERALD_RGB, 255))
    draw.rectangle((w - 1, 2, w - 1, h - 1), fill=(*DIVIDER_RGB, 255))

    save_bmp_24_birgb(img, out_path)


def generate_nsis_header(emblem_master: Image.Image, out_path: Path) -> None:
    """Generate 150x57 24-bit BI_RGB NSIS header BMP."""
    w, h = 150, 57
    # Pure #0E1116 across the canvas (keeps left edge strictly pure #0E1116)
    img = Image.new("RGBA", (w, h), (*SLATE_TOP_RGB, 255))

    # Subtle right-side checkerboard fade (strictly zero before x=68)
    sq = 12
    checker = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    cpx = checker.load()
    for x in range(68, w):
        fade = ((x - 68) / (w - 68)) ** 1.35
        for y in range(h - 2):
            if ((x // sq) + (y // sq)) % 2 == 0:
                a = round(34 * fade)
                cpx[x, y] = (16, 52, 34, a)
    img = Image.alpha_composite(img, checker)

    emblem_size = 38
    ex = w - emblem_size - 14
    ey = round((h - 2 - emblem_size) / 2)
    ecx = ex + emblem_size / 2.0
    ecy = ey + emblem_size / 2.0

    # Subtle radial emerald glow strictly on the right side
    glow_layer = add_radial_glow(
        Image.new("RGBA", (w, h), (0, 0, 0, 0)),
        ecx,
        ecy,
        radius=42,
        color_rgb=EMERALD_GLOW_RGB,
        max_alpha=0.22,
    )
    # Guarantee left edge stays pure #0E1116
    gpx = glow_layer.load()
    for y in range(h):
        for x in range(64):
            gpx[x, y] = (0, 0, 0, 0)
    img = Image.alpha_composite(img, glow_layer)

    emblem = make_squircle_icon(
        emblem_master,
        out_size=emblem_size,
        radius_ratio=0.22,
        border_alpha=72,
        border_width_ratio=0.025,
    )
    img.alpha_composite(emblem, dest=(ex, ey))

    # 2px #10B981 bottom bar
    draw = ImageDraw.Draw(img)
    draw.rectangle((0, h - 2, w - 1, h - 1), fill=(*EMERALD_RGB, 255))

    save_bmp_24_birgb(img, out_path)


def main() -> None:
    if not SVG_PATH.is_file():
        raise FileNotFoundError(f"Missing SVG source: {SVG_PATH}")

    # Snapshot existing PNG dimensions under src-tauri/icons so we preserve exact parity
    existing_ios_sizes: dict[Path, tuple[int, int]] = {}
    ios_dir = TAURI_ICONS_DIR / "ios"
    if ios_dir.is_dir():
        for p in sorted(ios_dir.glob("*.png")):
            with Image.open(p) as im:
                existing_ios_sizes[p] = im.size

    existing_round_sizes: dict[Path, tuple[int, int]] = {}
    android_dir = TAURI_ICONS_DIR / "android"
    if android_dir.is_dir():
        for p in sorted(android_dir.glob("mipmap-*/ic_launcher_round.png")):
            with Image.open(p) as im:
                existing_round_sizes[p] = im.size

    with tempfile.TemporaryDirectory(prefix="tactica-icons-") as tmp_str:
        tmp = Path(tmp_str)
        svg_2048 = render_svg_png(SVG_PATH, tmp / "svg_2048.png", 2048)

        # Masters:
        # - zoomed_1024: rook nicely prominent for rounded app icons & apple-touch-icon
        # - full_1024: exact 1.0x SVG framing for maskable & Android adaptive safe zones
        # - round_1024: slightly zoomed for circular Android launcher icons
        zoomed_1024 = crop_zoomed_square(svg_2048, 1024, zoom=1.28)
        full_1024 = crop_zoomed_square(svg_2048, 1024, zoom=1.0)
        round_1024 = crop_zoomed_square(svg_2048, 1024, zoom=1.18)
        ios_1024 = crop_zoomed_square(svg_2048, 1024, zoom=1.24).convert("RGB")

        rounded_1024 = make_squircle_icon(
            zoomed_1024,
            out_size=1024,
            radius_ratio=0.22,
            border_alpha=56,
            border_width_ratio=0.012,
        )

        # 1) Public web / PWA icons
        zoomed_1024.resize((180, 180), Image.Resampling.LANCZOS).convert("RGB").save(
            PUBLIC_DIR / "apple-touch-icon.png", format="PNG", optimize=True
        )
        rounded_1024.resize((192, 192), Image.Resampling.LANCZOS).save(
            PUBLIC_DIR / "pwa-192x192.png", format="PNG", optimize=True
        )
        rounded_1024.resize((512, 512), Image.Resampling.LANCZOS).save(
            PUBLIC_DIR / "pwa-512x512.png", format="PNG", optimize=True
        )
        full_1024.resize((512, 512), Image.Resampling.LANCZOS).convert("RGB").save(
            PUBLIC_DIR / "pwa-maskable-512x512.png", format="PNG", optimize=True
        )

        # 2) Tauri icon suite via @tauri-apps/cli icon
        master_rounded_path = tmp / "master_rounded.png"
        master_full_path = tmp / "master_full.png"
        rounded_1024.save(master_rounded_path, format="PNG")
        full_1024.convert("RGB").save(master_full_path, format="PNG")

        manifest = {
            "default": str(master_rounded_path),
            "bg_color": BG_DARK_HEX,
            "android_fg": str(master_full_path),
            "android_fg_scale": 100,
        }
        manifest_path = tmp / "tauri-icon-manifest.json"
        manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")

        subprocess.run(
            [
                "npx",
                "--no-install",
                "@tauri-apps/cli",
                "icon",
                str(manifest_path),
                "--output",
                str(TAURI_ICONS_DIR),
            ],
            cwd=REPO_ROOT,
            check=True,
        )

        # Ensure iOS icons are crisp full-bleed opaque #08130D (no rounded border box inside iOS mask)
        for ios_path, (iw, ih) in existing_ios_sizes.items():
            ios_1024.resize((iw, ih), Image.Resampling.LANCZOS).save(
                ios_path, format="PNG", optimize=True
            )

        # Replace tauri-cli's aliased circle crop with smooth anti-aliased Android round icons
        for round_path, (rw, _rh) in existing_round_sizes.items():
            make_circle_icon(
                round_1024,
                out_size=rw,
                border_alpha=56,
                border_width_ratio=0.014,
            ).save(round_path, format="PNG", optimize=True)

        # Ensure multi-size RGBA icon.ico contains 16/24/32/48/64/128/256
        ico_sizes = [(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)]
        rounded_1024.save(TAURI_ICONS_DIR / "icon.ico", format="ICO", sizes=ico_sizes)

        # 3) NSIS installer bitmaps (24-bit uncompressed BI_RGB)
        generate_nsis_sidebar(zoomed_1024, NSIS_DIR / "sidebar.bmp")
        generate_nsis_header(zoomed_1024, NSIS_DIR / "header.bmp")

    print("Brand icons regenerated successfully.")


if __name__ == "__main__":
    main()
