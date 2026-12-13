import json
import os
import sys
import tempfile
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from obsidian_frame import MASTER_W, MASTER_H, compose_card

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PROMPTS_PATH = os.path.join(ROOT_DIR, "tarot", "obsidian_reliquary_prompts.json")
RAW_DIR = os.path.join(ROOT_DIR, "images", "tarot", "raw")
WEB_DIR = os.path.join(ROOT_DIR, "images", "tarot", "web")
THUMB_DIR = os.path.join(ROOT_DIR, "images", "tarot", "thumb")

WEB_W, WEB_H = 756, 1134
THUMB_W, THUMB_H = 250, 375


def find_raw(cid):
    for ext in (".png", ".jpg", ".jpeg", ".webp"):
        p = os.path.join(RAW_DIR, f"{cid}{ext}")
        if os.path.exists(p):
            return p
    return None


def export_webp(cid, img_rgba):
    web_img = img_rgba.resize((WEB_W, WEB_H), Image.Resampling.LANCZOS)
    web_img.save(os.path.join(WEB_DIR, f"{cid}.webp"), format="WEBP", quality=90)
    thumb_img = img_rgba.resize((THUMB_W, THUMB_H), Image.Resampling.LANCZOS)
    thumb_img.save(os.path.join(THUMB_DIR, f"{cid}.webp"), format="WEBP", quality=85)


def main():
    os.makedirs(WEB_DIR, exist_ok=True)
    os.makedirs(THUMB_DIR, exist_ok=True)

    with open(PROMPTS_PATH, "r", encoding="utf-8") as f:
        cards = json.load(f)

    done = []
    missing = []

    raw_back = find_raw("card_back")
    if raw_back:
        with Image.open(raw_back) as raw:
            img = raw.convert("RGBA").resize((MASTER_W, MASTER_H), Image.Resampling.LANCZOS)
            export_webp("card_back", img)
        done.append("card_back")
    else:
        missing.append("card_back")

    with tempfile.TemporaryDirectory() as tmpdir:
        for card in cards:
            cid = card["id"]
            raw_path = find_raw(cid)
            if not raw_path:
                missing.append(cid)
                continue
            tmp_png = os.path.join(tmpdir, f"{cid}.png")
            compose_card(raw_path, tmp_png, card["numeral"], card["titleEn"])
            with Image.open(tmp_png) as img:
                export_webp(cid, img.convert("RGBA"))
            done.append(cid)

    print(f"Built WebP: {len(done)} / {len(cards) + 1}")
    if missing:
        print(f"Missing ({len(missing)}): {', '.join(missing[:15])}" + (" ..." if len(missing) > 15 else ""))


if __name__ == "__main__":
    main()
