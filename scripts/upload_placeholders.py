"""
Envia as 1025 imagens de scripts/placeholders ({id}.png) para a raiz do bucket "placeholder-cards".
O app usa a pasta v2/ (veja upload_placeholders_v2.py); este é o envio original.

Uso: python scripts/upload_placeholders.py
Requer: .env com VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY
"""

from __future__ import annotations

import sys
from pathlib import Path

from supabase_rest import Supabase, upload_files

PLACEHOLDERS_DIR = Path(__file__).resolve().parent / "placeholders"
BUCKET = "placeholder-cards"
TOTAL = 1025


def main(client: Supabase | None = None, folder: Path = PLACEHOLDERS_DIR) -> int:
    print(f"Encontrados {len(list(folder.glob('*.png')))} arquivos em {folder}")
    missing = [i for i in range(1, TOTAL + 1) if not (folder / f"{i}.png").exists()]
    if missing:
        print(f"Faltam {len(missing)} imagens (ex.: {', '.join(map(str, missing[:10]))}). Nada foi enviado.",
              file=sys.stderr)
        return 1

    client = client or Supabase.from_env()
    items = [(f"{i}.png", folder / f"{i}.png") for i in range(1, TOTAL + 1)]

    def progress(done: int) -> None:
        if done % 100 == 0 or done == TOTAL:
            print(f"  {done}/{TOTAL} enviados...")

    failed = upload_files(client, BUCKET, items, upsert=True, on_progress=progress)
    if failed:
        print(f"\nFalha em {len(failed)} uploads:\n" + "\n".join(failed[:20]), file=sys.stderr)
        return 1
    print(f'\nConcluído: {TOTAL} imagens enviadas para o bucket "{BUCKET}"')
    print(f"Teste de URL pública: {client.public_url(BUCKET, '1.png')}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
