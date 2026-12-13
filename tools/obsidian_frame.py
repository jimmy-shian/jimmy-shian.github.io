import os
import math
from PIL import Image, ImageDraw, ImageFont

MASTER_W = 1024
MASTER_H = 1536

OBSIDIAN = (9, 11, 18, 255)
DEEP_NAVY = (23, 27, 40, 255)
ROYAL_GOLD = (198, 161, 91, 255)
BRIGHT_GOLD = (232, 204, 138, 255)
DARK_GOLD = (128, 100, 48, 255)
ANTIQUE_SILVER = (217, 220, 229, 255)
DIM_SILVER = (150, 156, 170, 210)


def load_calligraphy_font(size):
    base_dir = os.path.dirname(os.path.abspath(__file__))
    candidates = [
        os.path.join(base_dir, "fonts", "PinyonScript-Regular.ttf"),
        os.path.join(base_dir, "fonts", "GreatVibes-Regular.ttf"),
        "C:/Windows/Fonts/georgiai.ttf",
    ]
    for fp in candidates:
        if os.path.exists(fp):
            try:
                return ImageFont.truetype(fp, size)
            except Exception:
                continue
    return ImageFont.load_default()


def load_serif_font(size):
    candidates = [
        "C:/Windows/Fonts/Cinzel-Regular.ttf",
        "C:/Windows/Fonts/timesbd.ttf",
        "C:/Windows/Fonts/georgiab.ttf",
        "C:/Windows/Fonts/palab.ttf",
        "C:/Windows/Fonts/georgia.ttf",
        "C:/Windows/Fonts/times.ttf",
    ]
    for fp in candidates:
        if os.path.exists(fp):
            try:
                return ImageFont.truetype(fp, size)
            except Exception:
                continue
    return ImageFont.load_default()


def chamfered_polygon(x0, y0, x1, y1, c):
    return [
        (x0 + c, y0),
        (x1 - c, y0),
        (x1, y0 + c),
        (x1, y1 - c),
        (x1 - c, y1),
        (x0 + c, y1),
        (x0, y1 - c),
        (x0, y0 + c),
    ]


def draw_tracked_text(draw, center_x, center_y, text, font, fill, tracking=4):
    if not text:
        return
    widths = [draw.textbbox((0, 0), ch, font=font)[2] - draw.textbbox((0, 0), ch, font=font)[0] for ch in text]
    total_w = sum(widths) + tracking * (len(text) - 1)
    bbox_full = draw.textbbox((0, 0), text, font=font)
    text_h = bbox_full[3] - bbox_full[1]
    cur_x = center_x - total_w / 2
    y_pos = center_y - text_h / 2 - bbox_full[1]
    for ch, w in zip(text, widths):
        draw.text((cur_x, y_pos), ch, font=font, fill=fill)
        cur_x += w + tracking


def draw_corner_ornament(draw, cx, cy, dx, dy, color, size=14):
    draw.line([(cx, cy), (cx + dx * size, cy)], fill=color, width=2)
    draw.line([(cx, cy), (cx, cy + dy * size)], fill=color, width=2)
    r = 3
    draw.polygon(
        [(cx + dx * 6, cy + dy * 6 - r), (cx + dx * 6 + r, cy + dy * 6),
         (cx + dx * 6, cy + dy * 6 + r), (cx + dx * 6 - r, cy + dy * 6)],
        fill=color,
    )


def build_frame_overlay(width=MASTER_W, height=MASTER_H):
    overlay = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)

    pad_outer = 28
    pad_inner = 42
    pad_art_x = 56
    pad_top = 128
    pad_bot = 152

    mask = Image.new("L", (width, height), 255)
    mask_draw = ImageDraw.Draw(mask)
    art_poly = chamfered_polygon(pad_art_x, pad_top, width - pad_art_x, height - pad_bot, 22)
    mask_draw.polygon(art_poly, fill=0)

    border_bg = Image.new("RGBA", (width, height), OBSIDIAN)
    overlay = Image.composite(border_bg, overlay, mask)
    draw = ImageDraw.Draw(overlay)

    outer_poly = chamfered_polygon(pad_outer, pad_outer, width - pad_outer, height - pad_outer, 28)
    draw.polygon(outer_poly, outline=ROYAL_GOLD, width=3)

    mid_poly = chamfered_polygon(pad_outer + 5, pad_outer + 5, width - pad_outer - 5, height - pad_outer - 5, 25)
    draw.polygon(mid_poly, outline=DARK_GOLD, width=1)

    inner_poly = chamfered_polygon(pad_inner, pad_inner, width - pad_inner, height - pad_inner, 22)
    draw.polygon(inner_poly, outline=DIM_SILVER, width=1)

    draw.polygon(art_poly, outline=ROYAL_GOLD, width=2)
    art_inner = chamfered_polygon(pad_art_x + 4, pad_top + 4, width - pad_art_x - 4, height - pad_bot - 4, 19)
    draw.polygon(art_inner, outline=(198, 161, 91, 120), width=1)

    draw_corner_ornament(draw, pad_inner + 8, pad_inner + 8, 1, 1, ROYAL_GOLD)
    draw_corner_ornament(draw, width - pad_inner - 8, pad_inner + 8, -1, 1, ROYAL_GOLD)
    draw_corner_ornament(draw, pad_inner + 8, height - pad_inner - 8, 1, -1, ROYAL_GOLD)
    draw_corner_ornament(draw, width - pad_inner - 8, height - pad_inner - 8, -1, -1, ROYAL_GOLD)

    cx = width // 2
    top_y = (pad_inner + pad_top) // 2
    draw.line([(pad_art_x + 40, top_y), (cx - 95, top_y)], fill=DARK_GOLD, width=1)
    draw.line([(cx + 95, top_y), (width - pad_art_x - 40, top_y)], fill=DARK_GOLD, width=1)

    for sx in (cx - 82, cx + 82):
        draw.polygon([(sx, top_y - 4), (sx + 4, top_y), (sx, top_y + 4), (sx - 4, top_y)], fill=ROYAL_GOLD)

    bot_y = height - (pad_inner + pad_bot) // 2
    draw.line([(pad_art_x + 30, bot_y - 34), (width - pad_art_x - 30, bot_y - 34)], fill=DARK_GOLD, width=1)
    draw.polygon([(cx, bot_y - 38), (cx + 5, bot_y - 34), (cx, bot_y - 30), (cx - 5, bot_y - 34)], fill=ROYAL_GOLD)

    return overlay


def compose_card(art_path, out_path, numeral_text, title_en):
    base = Image.new("RGBA", (MASTER_W, MASTER_H), OBSIDIAN)
    with Image.open(art_path) as raw:
        art = raw.convert("RGBA")
        target_ratio = MASTER_W / MASTER_H
        src_ratio = art.width / art.height
        if src_ratio > target_ratio:
            new_w = int(art.height * target_ratio)
            left = (art.width - new_w) // 2
            art = art.crop((left, 0, left + new_w, art.height))
        else:
            new_h = int(art.width / target_ratio)
            top = (art.height - new_h) // 2
            art = art.crop((0, top, art.width, top + new_h))
        art = art.resize((MASTER_W, MASTER_H), Image.Resampling.LANCZOS)
        base.paste(art, (0, 0))

    frame = build_frame_overlay(MASTER_W, MASTER_H)
    composed = Image.alpha_composite(base, frame)
    draw = ImageDraw.Draw(composed)

    num_font = load_serif_font(40)
    title_font = load_calligraphy_font(62)

    cx = MASTER_W // 2
    top_y = (42 + 128) // 2
    bot_y = MASTER_H - (42 + 152) // 2 + 6

    draw_tracked_text(draw, cx, top_y, numeral_text.upper(), num_font, BRIGHT_GOLD, tracking=6)
    draw.text((cx, bot_y), title_en, font=title_font, fill=ANTIQUE_SILVER, anchor="mm")

    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    composed.save(out_path, format="PNG", optimize=True)
    return out_path
