"""
Extrai as 1025 imagens placeholder do PDF "Free Pokémon Placeholder Card Generator".
O PDF tem 9 cartas por página em grade 3×3 (3 colunas, 3 linhas).
Salva cada imagem como {pokemon_id}.png na pasta scripts/placeholders/.

Dependências: pip install -r scripts/requirements.txt
Uso: python scripts/extract_placeholders.py
"""

import pymupdf
import os
from PIL import Image
import io

PDF_PATH = r"C:\Users\lucas\Downloads\Free Pokémon Placeholder Card Generator _ TCG Binder Tool.pdf"
OUTPUT_DIR = os.path.join(os.path.dirname(__file__), "placeholders")
TOTAL_POKEMON = 1025
COLS = 3
ROWS = 3
PER_PAGE = COLS * ROWS  # 9
DPI = 150

os.makedirs(OUTPUT_DIR, exist_ok=True)

scale = DPI / 72.0
mat = pymupdf.Matrix(scale, scale)

doc = pymupdf.open(PDF_PATH)
total_pages = len(doc)
print(f"PDF tem {total_pages} páginas — esperado ~{(TOTAL_POKEMON + PER_PAGE - 1) // PER_PAGE} páginas")

pokemon_id = 1
saved = 0

for page_num in range(total_pages):
    if pokemon_id > TOTAL_POKEMON:
        break

    page = doc[page_num]
    pix = page.get_pixmap(matrix=mat, colorspace=pymupdf.csRGB)
    img = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)

    img_w, img_h = img.size
    margin_x = int(img_w * 0.05)
    margin_y = int(img_h * 0.05)
    usable_w = img_w - 2 * margin_x
    usable_h = img_h - 2 * margin_y
    card_w = usable_w // COLS
    card_h = usable_h // ROWS

    for row in range(ROWS):
        for col in range(COLS):
            if pokemon_id > TOTAL_POKEMON:
                break

            x0 = margin_x + col * card_w
            y0 = margin_y + row * card_h
            x1 = x0 + card_w
            y1 = y0 + card_h

            card_img = img.crop((x0, y0, x1, y1))
            out_path = os.path.join(OUTPUT_DIR, f"{pokemon_id}.png")
            card_img.save(out_path, "PNG")
            pokemon_id += 1
            saved += 1
            if saved % 100 == 0:
                print(f"  {saved} imagens extraídas...")

        if pokemon_id > TOTAL_POKEMON:
            break

doc.close()
print(f"Concluído: {saved} imagens salvas em '{OUTPUT_DIR}'")

files = [f for f in os.listdir(OUTPUT_DIR) if f.endswith(".png")]
print(f"Arquivos na pasta: {len(files)} (esperado: {TOTAL_POKEMON})")
if len(files) != TOTAL_POKEMON:
    print("AVISO: contagem diferente — ajuste margin_x/margin_y se necessário.")
