import json
import math
import os
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from obsidian_frame import (
    MASTER_W,
    MASTER_H,
    draw_tracked_text,
    load_calligraphy_font,
    load_serif_font,
)

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PLAN_PATH = os.path.join(ROOT_DIR, "tarot", "obsidian_reliquary_prompts.json")
RAW_DIR = os.path.join(ROOT_DIR, "images", "tarot", "v2_raw")
OUT_DIR = os.path.join(ROOT_DIR, "images", "tarot", "v2")

WEB_W, WEB_H = 756, 1134
THUMB_W, THUMB_H = 250, 375
SUPERSAMPLE = 2

CARTOUCHE_HALF_W, CARTOUCHE_HALF_H = 316, 50
INNER_HALF_W = CARTOUCHE_HALF_W - 6
INNER_HALF_H = CARTOUCHE_HALF_H - 4
PLATE_Y = 1455
TITLE_SIZE = 68
TITLE_PAD_X, TITLE_PAD_Y = 18, 4
SHADOW_DX, SHADOW_DY = 1, 2

TITANIUM_LIP = (66, 70, 82, 255)
GOLD_BRIGHT = (244, 224, 174, 255)
GOLD_MID = (214, 184, 124, 242)
GOLD_SOFT = (182, 148, 92, 185)
GOLD_FAINT = (164, 134, 82, 120)
GOLD_DARK = (118, 94, 54, 150)
PLATINUM_NUM = (238, 220, 178, 255)
PURE_BLACK = (3, 3, 5, 255)


def load_title_script_font(size):
    fp = os.path.join(os.path.dirname(os.path.abspath(__file__)), "fonts", "GreatVibes-Regular.ttf")
    if os.path.exists(fp):
        return ImageFont.truetype(fp, size)
    return load_calligraphy_font(size)


def fit_title_font(text):
    max_w = 2 * (INNER_HALF_W - TITLE_PAD_X) - SHADOW_DX
    max_h = 2 * (INNER_HALF_H - TITLE_PAD_Y) - SHADOW_DY
    for size in range(TITLE_SIZE, 0, -1):
        font = load_title_script_font(size)
        left, top, right, bottom = font.getbbox(text)
        if right - left <= max_w and bottom - top <= max_h:
            return font
    raise ValueError(f"Title does not fit the cartouche: {text!r}")


def make_matte_titanium_bg(width, height):
    y = np.linspace(0.0, 1.0, height, dtype=np.float32)[:, None]
    x = np.linspace(0.0, 1.0, width, dtype=np.float32)[None, :]
    vignette = 1.0 - 0.35 * ((x - 0.5) ** 2 + (y - 0.48) ** 2) * 2.2
    sheen = np.exp(-((y - 0.18) ** 2) / 0.08) * 5.0 + np.exp(-((y - 0.85) ** 2) / 0.06) * 3.0
    base_r = np.clip(10.0 + vignette * 5.0 + sheen * 0.9, 6, 26)
    base_g = np.clip(10.0 + vignette * 5.0 + sheen * 0.9, 6, 26)
    base_b = np.clip(13.0 + vignette * 6.5 + sheen * 1.1, 8, 32)
    alpha = np.full((height, width), 255, dtype=np.uint8)
    arr = np.dstack([base_r.astype(np.uint8), base_g.astype(np.uint8), base_b.astype(np.uint8), alpha])
    return Image.fromarray(arr, mode="RGBA")


def make_gold_gradient(width, height):
    y = np.linspace(0.0, 1.0, max(1, height), dtype=np.float32)
    r = np.where(y <= 0.45, 248 + (232 - 248) * (y / 0.45), 232 + (182 - 232) * ((y - 0.45) / 0.55))
    g = np.where(y <= 0.45, 233 + (204 - 233) * (y / 0.45), 204 + (142 - 204) * ((y - 0.45) / 0.55))
    b = np.where(y <= 0.45, 194 + (140 - 194) * (y / 0.45), 140 + (82 - 140) * ((y - 0.45) / 0.55))
    strip = np.stack([r, g, b, np.full_like(r, 255)], axis=1).astype(np.uint8)
    arr = np.broadcast_to(strip[:, None, :], (max(1, height), max(1, width), 4)).copy()
    return Image.fromarray(arr, mode="RGBA")


def draw_foil_script(canvas, center_x, center_y, text, font):
    bbox = font.getbbox(text)
    tw = bbox[2] - bbox[0]
    th = bbox[3] - bbox[1]
    pad = 18
    mw, mh = tw + pad * 2, th + pad * 2
    mask = Image.new("L", (mw, mh), 0)
    md = ImageDraw.Draw(mask)
    tx = pad - bbox[0]
    ty = pad - bbox[1]
    md.text((tx, ty), text, font=font, fill=255)

    shadow = Image.new("RGBA", (mw, mh), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.text((tx + SHADOW_DX, ty + SHADOW_DY), text, font=font, fill=(0, 0, 0, 195))
    grad = make_gold_gradient(mw, mh)
    foil = Image.new("RGBA", (mw, mh), (0, 0, 0, 0))
    foil.paste(grad, (0, 0), mask)

    # Center the rendered ink and shadow together, excluding transparent margins.
    title = Image.alpha_composite(shadow, foil)
    left, top, right, bottom = title.getbbox()
    px = round(center_x - (left + right) / 2)
    py = round(center_y - (top + bottom) / 2)
    canvas.alpha_composite(title, (px, py))


def concave_rect_points(x0, y0, x1, y1, r, steps=18, *, join_at_edges=False):
    pts = []
    corners = [
        (x0, y0, 0.0, math.pi * 0.5),
        (x1, y0, math.pi * 0.5, math.pi),
        (x1, y1, math.pi, math.pi * 1.5),
        (x0, y1, math.pi * 1.5, math.pi * 2.0),
    ]
    for cx, cy, a0, a1 in corners:
        # The cartouche needs straight sides on the specified bounds. The other
        # frame paths join the opposite arc ends, inset by the corner radius.
        if join_at_edges:
            a0, a1 = a1, a0
        for i in range(steps + 1):
            a = a0 + (a1 - a0) * (i / steps)
            pts.append((cx + math.cos(a) * r, cy + math.sin(a) * r))
    return pts


def draw_star4(draw, cx, cy, r_outer, r_inner, fill):
    pts = []
    for i in range(8):
        ang = i * math.pi / 4.0 - math.pi / 2.0
        rad = r_outer if i % 2 == 0 else r_inner
        pts.append((cx + math.cos(ang) * rad, cy + math.sin(ang) * rad))
    draw.polygon(pts, fill=fill)


def draw_diamond(draw, cx, cy, rx, ry=None, fill=None, outline=None, width=1):
    if ry is None:
        ry = rx
    pts = [(cx, cy - ry), (cx + rx, cy), (cx, cy + ry), (cx - rx, cy)]
    draw.polygon(pts, fill=fill, outline=outline, width=width)


def draw_dot(draw, cx, cy, r, fill):
    draw.ellipse((cx - r, cy - r, cx + r, cy + r), fill=fill)


def draw_corner_filigree(draw, ox, oy, dx, dy, s):
    def p(x, y):
        return (ox + dx * x * s, oy + dy * y * s)

    draw.line([p(0, 0), p(48, 0)], fill=GOLD_MID, width=max(1, int(2.2 * s)))
    draw.line([p(0, 0), p(0, 48)], fill=GOLD_MID, width=max(1, int(2.2 * s)))
    draw.line([p(8, 8), p(38, 8)], fill=GOLD_SOFT, width=max(1, int(1.3 * s)))
    draw.line([p(8, 8), p(8, 38)], fill=GOLD_SOFT, width=max(1, int(1.3 * s)))

    draw.line([p(0, 26), p(26, 0)], fill=GOLD_BRIGHT, width=max(1, int(1.6 * s)))
    draw.line([p(0, 34), p(34, 0)], fill=GOLD_FAINT, width=max(1, int(1.0 * s)))
    draw.line([p(16, 16), p(29, 29)], fill=GOLD_SOFT, width=max(1, int(1.3 * s)))

    bx0 = min(ox + dx * 2 * s, ox + dx * 18 * s)
    bx1 = max(ox + dx * 2 * s, ox + dx * 18 * s)
    by0 = min(oy + dy * 2 * s, oy + dy * 18 * s)
    by1 = max(oy + dy * 2 * s, oy + dy * 18 * s)
    draw.rectangle((bx0, by0, bx1, by1), outline=GOLD_BRIGHT, width=max(1, int(1.5 * s)))

    draw_star4(draw, *p(11, 11), 8.5 * s, 2.2 * s, GOLD_BRIGHT)
    draw_diamond(draw, *p(30, 30), 4.6 * s, 4.6 * s, fill=None, outline=GOLD_BRIGHT, width=max(1, int(1.4 * s)))
    draw_dot(draw, *p(30, 30), 1.8 * s, GOLD_BRIGHT)

    draw_diamond(draw, *p(56, 0), 4.2 * s, 2.8 * s, fill=GOLD_BRIGHT)
    draw_diamond(draw, *p(0, 56), 2.8 * s, 4.2 * s, fill=GOLD_BRIGHT)
    draw_dot(draw, *p(68, 0), 2.0 * s, GOLD_MID)
    draw_dot(draw, *p(0, 68), 2.0 * s, GOLD_MID)
    draw_dot(draw, *p(44, 8), 1.8 * s, GOLD_SOFT)
    draw_dot(draw, *p(8, 44), 1.8 * s, GOLD_SOFT)

    pts_arc = []
    for i in range(17):
        a = (math.pi * 0.5) * (i / 16.0)
        pts_arc.append(p(math.cos(a) * 32.0 + 10.0, math.sin(a) * 32.0 + 10.0))
    draw.line(pts_arc, fill=GOLD_SOFT, width=max(1, int(1.2 * s)))


def draw_side_ornament(draw, x, cy, s, outward_sign):
    draw.line([(x, cy - 110 * s), (x, cy - 22 * s)], fill=GOLD_SOFT, width=max(1, int(1.4 * s)))
    draw.line([(x, cy + 22 * s), (x, cy + 110 * s)], fill=GOLD_SOFT, width=max(1, int(1.4 * s)))
    draw_diamond(draw, x, cy, 5.2 * s, 9.5 * s, fill=(10, 10, 14, 255), outline=GOLD_BRIGHT, width=max(1, int(1.5 * s)))
    draw_dot(draw, x, cy, 2.1 * s, GOLD_BRIGHT)
    draw_star4(draw, x + outward_sign * 0.0, cy - 17 * s, 4.2 * s, 1.3 * s, GOLD_MID)
    draw_star4(draw, x + outward_sign * 0.0, cy + 17 * s, 4.2 * s, 1.3 * s, GOLD_MID)
    draw_dot(draw, x, cy - 118 * s, 2.0 * s, GOLD_MID)
    draw_dot(draw, x, cy + 118 * s, 2.0 * s, GOLD_MID)


def draw_edge_center_star(draw, cx, y, s, horizontal=True):
    if horizontal:
        draw.line([(cx - 104 * s, y), (cx - 24 * s, y)], fill=GOLD_SOFT, width=max(1, int(1.4 * s)))
        draw.line([(cx + 24 * s, y), (cx + 104 * s, y)], fill=GOLD_SOFT, width=max(1, int(1.4 * s)))
        draw_diamond(draw, cx, y, 10 * s, 5.2 * s, fill=(10, 10, 14, 255), outline=GOLD_BRIGHT, width=max(1, int(1.5 * s)))
        draw_star4(draw, cx, y, 6.8 * s, 1.8 * s, GOLD_BRIGHT)
        draw_dot(draw, cx - 18 * s, y, 1.8 * s, GOLD_BRIGHT)
        draw_dot(draw, cx + 18 * s, y, 1.8 * s, GOLD_BRIGHT)
        draw_dot(draw, cx - 112 * s, y, 2.0 * s, GOLD_MID)
        draw_dot(draw, cx + 112 * s, y, 2.0 * s, GOLD_MID)


def draw_top_crest(draw, cx, top_y, art_x, width, s):
    left_end = art_x + 36 * s
    right_end = width - art_x - 36 * s
    draw.line([(left_end, top_y), (cx - 116 * s, top_y)], fill=GOLD_SOFT, width=max(1, int(1.4 * s)))
    draw.line([(cx + 116 * s, top_y), (right_end, top_y)], fill=GOLD_SOFT, width=max(1, int(1.4 * s)))
    draw.line([(left_end + 34 * s, top_y - 6 * s), (cx - 128 * s, top_y - 6 * s)], fill=GOLD_FAINT, width=max(1, int(1.0 * s)))
    draw.line([(cx + 128 * s, top_y - 6 * s), (right_end - 34 * s, top_y - 6 * s)], fill=GOLD_FAINT, width=max(1, int(1.0 * s)))

    for side in (-1, 1):
        draw_star4(draw, cx + side * 92 * s, top_y, 7.2 * s, 1.9 * s, GOLD_BRIGHT)
        draw_diamond(draw, cx + side * 112 * s, top_y, 4.0 * s, 3.0 * s, fill=GOLD_MID)
        draw_dot(draw, cx + side * 128 * s, top_y, 2.0 * s, GOLD_BRIGHT)
        draw_dot(draw, left_end - 8 * s if side == -1 else right_end + 8 * s, top_y, 2.0 * s, GOLD_MID)

    arch_w, arch_h = 80 * s, 18 * s
    draw.arc((cx - arch_w, top_y - arch_h, cx + arch_w, top_y + arch_h), start=180, end=360, fill=GOLD_MID, width=max(1, int(1.5 * s)))
    draw.arc((cx - arch_w, top_y - arch_h, cx + arch_w, top_y + arch_h), start=0, end=180, fill=GOLD_SOFT, width=max(1, int(1.2 * s)))
    draw.line([(cx - 64 * s, top_y - arch_h - 4 * s), (cx + 64 * s, top_y - arch_h - 4 * s)], fill=GOLD_FAINT, width=max(1, int(1.0 * s)))
    draw_diamond(draw, cx, top_y - arch_h - 4 * s, 4.4 * s, 4.4 * s, fill=GOLD_BRIGHT)


def draw_bottom_cartouche(draw, cx, plate_y, art_x, width, s):
    cw, ch = CARTOUCHE_HALF_W * s, CARTOUCHE_HALF_H * s
    iw, ih = INNER_HALF_W * s, INNER_HALF_H * s
    outer_pts = concave_rect_points(cx - cw, plate_y - ch, cx + cw, plate_y + ch, 12 * s, steps=14, join_at_edges=True)
    inner_pts = concave_rect_points(cx - iw, plate_y - ih, cx + iw, plate_y + ih, 9 * s, steps=14, join_at_edges=True)
    draw.polygon(outer_pts, fill=(9, 9, 13, 255), outline=GOLD_MID, width=max(1, int(2.0 * s)))
    draw.polygon(inner_pts, outline=GOLD_FAINT, width=max(1, int(1.1 * s)))

    for side in (-1, 1):
        edge_x = cx + side * cw
        outer_x = width - art_x - 24 * s if side == 1 else art_x + 24 * s
        draw.line([(edge_x + side * 6 * s, plate_y), (outer_x, plate_y)], fill=GOLD_MID, width=max(1, int(1.6 * s)))
        draw.line([(edge_x + side * 12 * s, plate_y - 6 * s), (outer_x - side * 14 * s, plate_y - 6 * s)], fill=GOLD_FAINT, width=max(1, int(1.0 * s)))
        draw.line([(edge_x + side * 12 * s, plate_y + 6 * s), (outer_x - side * 14 * s, plate_y + 6 * s)], fill=GOLD_FAINT, width=max(1, int(1.0 * s)))
        draw_diamond(draw, edge_x + side * 16 * s, plate_y, 7.5 * s, 5.0 * s, fill=(10, 10, 14, 255), outline=GOLD_BRIGHT, width=max(1, int(1.5 * s)))
        draw_star4(draw, edge_x + side * 16 * s, plate_y, 5.0 * s, 1.4 * s, GOLD_BRIGHT)
        draw_dot(draw, outer_x + side * 6 * s, plate_y, 2.2 * s, GOLD_BRIGHT)

    draw_diamond(draw, cx, plate_y - ch, 6.2 * s, 4.2 * s, fill=(10, 10, 14, 255), outline=GOLD_BRIGHT, width=max(1, int(1.4 * s)))
    draw_dot(draw, cx, plate_y - ch, 1.8 * s, GOLD_BRIGHT)
    draw_star4(draw, cx, plate_y + ch, 6.5 * s, 1.9 * s, GOLD_BRIGHT)
    draw.line([(cx - 100 * s, plate_y - ch), (cx - 12 * s, plate_y - ch)], fill=GOLD_BRIGHT, width=max(1, int(1.3 * s)))
    draw.line([(cx + 12 * s, plate_y - ch), (cx + 100 * s, plate_y - ch)], fill=GOLD_BRIGHT, width=max(1, int(1.3 * s)))


def build_pvd_frame(width=MASTER_W, height=MASTER_H, is_back=False):
    s = SUPERSAMPLE
    w, h = width * s, height * s
    outer_pad = 14 * s
    inner_pad = 24 * s
    art_x = 40 * s
    art_top = (42 if is_back else 82) * s
    art_bot = (42 if is_back else 118) * s

    overlay = make_matte_titanium_bg(w, h)
    art_poly = concave_rect_points(art_x, art_top, w - art_x, h - art_bot, 22 * s, steps=20)
    mask = Image.new("L", (w, h), 255)
    ImageDraw.Draw(mask).polygon(art_poly, fill=0)
    transparent = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    overlay = Image.composite(overlay, transparent, mask)
    draw = ImageDraw.Draw(overlay)

    draw.rectangle((0, 0, w - 1, h - 1), outline=TITANIUM_LIP, width=max(1, 3 * s))
    draw.rectangle((4 * s, 4 * s, w - 4 * s, h - 4 * s), outline=(26, 28, 34, 255), width=max(1, 2 * s))

    outer_pts = concave_rect_points(outer_pad, outer_pad, w - outer_pad, h - outer_pad, 18 * s, steps=18, join_at_edges=True)
    inner_pts = concave_rect_points(inner_pad, inner_pad, w - inner_pad, h - inner_pad, 14 * s, steps=18, join_at_edges=True)
    draw.polygon(outer_pts, outline=GOLD_MID, width=max(1, int(2.6 * s)))
    draw.polygon(inner_pts, outline=GOLD_SOFT, width=max(1, int(1.4 * s)))

    art_outer_poly = concave_rect_points(art_x - 5 * s, art_top - 5 * s, w - art_x + 5 * s, h - art_bot + 5 * s, 25 * s, steps=20)
    draw.polygon(art_outer_poly, outline=GOLD_DARK, width=max(1, int(1.4 * s)))
    draw.polygon(art_poly, outline=GOLD_BRIGHT, width=max(1, int(2.2 * s)))

    draw_corner_filigree(draw, outer_pad + 8 * s, outer_pad + 8 * s, 1, 1, s)
    draw_corner_filigree(draw, w - outer_pad - 8 * s, outer_pad + 8 * s, -1, 1, s)
    draw_corner_filigree(draw, outer_pad + 8 * s, h - outer_pad - 8 * s, 1, -1, s)
    draw_corner_filigree(draw, w - outer_pad - 8 * s, h - outer_pad - 8 * s, -1, -1, s)

    mid_y = h // 2
    draw_side_ornament(draw, (outer_pad + inner_pad) // 2 + 1 * s, mid_y, s, -1)
    draw_side_ornament(draw, w - (outer_pad + inner_pad) // 2 - 1 * s, mid_y, s, 1)

    cx = w // 2
    if is_back:
        draw_edge_center_star(draw, cx, (outer_pad + art_top) // 2 - 1 * s, s)
        draw_edge_center_star(draw, cx, h - (outer_pad + art_bot) // 2 + 1 * s, s)
        rot = overlay.rotate(180)
        overlay = Image.blend(overlay, rot, 0.5)
    else:
        top_y = (inner_pad + art_top) // 2 + 1 * s
        plate_y = PLATE_Y * s
        draw_top_crest(draw, cx, top_y, art_x, w, s)
        draw_bottom_cartouche(draw, cx, plate_y, art_x, w, s)

    overlay_small = overlay.resize((width, height), Image.Resampling.LANCZOS)
    window_box = (art_x // s, art_top // s, (w - art_x) // s, (h - art_bot) // s)
    return overlay_small, window_box


def place_art(art_path, window_box, fit_mode="contain_black"):
    canvas = Image.new("RGBA", (MASTER_W, MASTER_H), PURE_BLACK)
    x0, y0, x1, y1 = window_box
    win_w, win_h = x1 - x0, y1 - y0
    with Image.open(art_path) as raw:
        art = raw.convert("RGBA")
        src_ratio = art.width / art.height
        win_ratio = win_w / win_h
        if fit_mode == "cover":
            if src_ratio > win_ratio:
                new_w = int(art.height * win_ratio)
                left = (art.width - new_w) // 2
                art = art.crop((left, 0, left + new_w, art.height))
            else:
                new_h = int(art.width / win_ratio)
                top = (art.height - new_h) // 2
                art = art.crop((0, top, art.width, top + new_h))
            art = art.resize((win_w, win_h), Image.Resampling.LANCZOS)
            canvas.paste(art, (x0, y0))
        else:
            scale = min(win_w / art.width, win_h / art.height)
            rw = int(round(art.width * scale))
            rh = int(round(art.height * scale))
            art = art.resize((rw, rh), Image.Resampling.LANCZOS)
            px = x0 + (win_w - rw) // 2
            py = y0 + (win_h - rh) // 2
            canvas.paste(art, (px, py))
    return canvas


def compose_v2_card(art_path, cid, numeral, title_en, fit_mode="contain_black"):
    is_back = cid == "card_back"
    frame, window_box = build_pvd_frame(MASTER_W, MASTER_H, is_back=is_back)
    base = place_art(art_path, window_box, fit_mode=fit_mode)
    composed = Image.alpha_composite(base, frame)

    if is_back:
        arr = np.asarray(composed.convert("RGBA"), dtype=np.float32)
        rot = np.rot90(arr, 2)
        sym = np.round((arr + rot) * 0.5).astype(np.uint8)
        composed = Image.fromarray(sym, mode="RGBA")
    else:
        draw = ImageDraw.Draw(composed)
        cx = MASTER_W // 2
        top_y = (24 + 82) // 2 + 1
        plate_y = PLATE_Y
        num_text = numeral.upper()
        num_size = 28 if len(num_text) <= 4 else 21
        num_font = load_serif_font(num_size)
        draw_tracked_text(draw, cx, top_y, num_text, num_font, PLATINUM_NUM, tracking=4)

        title_font = fit_title_font(title_en)
        draw_foil_script(composed, cx, plate_y, title_en, title_font)

    return composed


def save_outputs(cid, img_rgba, out_dir=OUT_DIR):
    os.makedirs(out_dir, exist_ok=True)
    web_img = img_rgba.resize((WEB_W, WEB_H), Image.Resampling.LANCZOS)
    thumb_dir = os.path.join(out_dir, "thumb")
    os.makedirs(thumb_dir, exist_ok=True)
    thumb_img = img_rgba.resize((THUMB_W, THUMB_H), Image.Resampling.LANCZOS)
    if cid == "card_back":
        web_img.save(os.path.join(out_dir, f"{cid}.webp"), format="WEBP", lossless=True)
        thumb_img.save(os.path.join(thumb_dir, f"{cid}.webp"), format="WEBP", lossless=True)
    else:
        web_img.save(os.path.join(out_dir, f"{cid}.webp"), format="WEBP", quality=92)
        thumb_img.save(os.path.join(thumb_dir, f"{cid}.webp"), format="WEBP", quality=86)


def find_raw(cid, raw_dir=RAW_DIR):
    for ext in (".png", ".jpg", ".jpeg", ".webp"):
        p = os.path.join(raw_dir, f"{cid}{ext}")
        if os.path.exists(p):
            return p
    return None


def main():
    targets = set(sys.argv[1:])
    cards = json.load(open(PLAN_PATH, encoding="utf-8"))
    entries = [{"id": "card_back", "numeral": "", "titleEn": ""}] + cards
    built = []
    missing = []
    for c in entries:
        cid = c["id"]
        if targets and cid not in targets:
            continue
        raw_path = find_raw(cid)
        if not raw_path:
            missing.append(cid)
            continue
        img = compose_v2_card(raw_path, cid, c["numeral"], c["titleEn"])
        save_outputs(cid, img)
        built.append(cid)
    print(f"Built v2 WebP: {len(built)} | Missing: {len(missing)}")
    if built:
        print("Built:", ", ".join(built[:12]) + (" ..." if len(built) > 12 else ""))


if __name__ == "__main__":
    main()
