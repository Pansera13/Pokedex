"""
Apaga TODAS as imagens da raiz do bucket "placeholder-cards" e envia de novo as 1025 de scripts/placeholders.
Para antes de apagar se a pasta local não tiver exatamente 1025 imagens.

Uso: python scripts/replace_placeholders.py
Requer: .env com VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY e policy de DELETE/INSERT no bucket.
"""

from __future__ import annotations

import sys
from pathlib import Path

from supabase_rest import Supabase, SupabaseError, upload_files

DIR = Path(__file__).resolve().parent / "placeholders"
BUCKET = "placeholder-cards"
TOTAL = 1025
PAGE = 1000
REMOVE_CHUNK = 100


def list_files(client: Supabase) -> list[str]:
    """Só arquivos da raiz: pastas (como v2/) vêm sem id e ficam de fora."""
    names: list[str] = []
    offset = 0
    while True:
        page = client.list_objects(BUCKET, limit=PAGE, offset=offset)
        names += [o["name"] for o in page if o.get("id")]
        if len(page) < PAGE:
            return names
        offset += PAGE


def remove_all(client: Supabase, names: list[str]) -> int:
    removed = 0
    for start in range(0, len(names), REMOVE_CHUNK):
        removed += len(client.remove_objects(BUCKET, names[start:start + REMOVE_CHUNK]))
    return removed


def main(client: Supabase | None = None, folder: Path = DIR) -> int:
    local = sorted(folder.glob("*.png"))
    if len(local) != TOTAL:
        print(f"Esperava {TOTAL} imagens em {folder}, encontrei {len(local)}. Parando antes de apagar.",
              file=sys.stderr)
        return 1

    client = client or Supabase.from_env()
    try:
        existing = list_files(client)
        print(f"{len(existing)} arquivos no bucket")
        removed = remove_all(client, existing)
    except SupabaseError as error:
        print(f"Erro no bucket: {error}", file=sys.stderr)
        return 1
    print(f"Apagados: {removed}/{len(existing)}")
    if removed < len(existing):
        print("Nem tudo foi apagado (provavelmente falta policy de DELETE no bucket). Parando.", file=sys.stderr)
        return 1

    def progress(done: int) -> None:
        if done % 100 == 0:
            print(f"  {done}/{len(local)} enviados...")

    failed = upload_files(client, BUCKET, [(f.name, f) for f in local], upsert=False, on_progress=progress)
    if failed:
        print(f"Falha em {len(failed)} uploads:\n" + "\n".join(failed[:20]), file=sys.stderr)
        return 1
    print(f"Concluído: {len(local)} imagens enviadas")
    return 0


if __name__ == "__main__":
    sys.exit(main())
