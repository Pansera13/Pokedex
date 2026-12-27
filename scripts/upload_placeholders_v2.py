"""
Envia os 1025 placeholders para placeholder-cards/v2/ (caminho usado pelo app).
Usa scripts/placeholders e, quando existe, a versão de scripts/placeholders-corrigidos com o mesmo nome.

Uso: python scripts/upload_placeholders_v2.py
Requer uma policy temporária de INSERT/UPDATE para anon no bucket placeholder-cards.
"""

from __future__ import annotations

import sys
from pathlib import Path

from supabase_rest import Supabase, upload_files

HERE = Path(__file__).resolve().parent
BASE_DIR = HERE / "placeholders"
FIXED_DIR = HERE / "placeholders-corrigidos"
BUCKET = "placeholder-cards"
PREFIX = "v2"


def plan_uploads(base_dir: Path, fixed_dir: Path) -> list[tuple[str, Path]]:
    """(caminho no bucket, arquivo local): o corrigido substitui o original de mesmo nome."""
    fixed = {f.name for f in fixed_dir.glob("*.png")} if fixed_dir.exists() else set()
    return [
        (f"{PREFIX}/{f.name}", (fixed_dir if f.name in fixed else base_dir) / f.name)
        for f in sorted(base_dir.glob("*.png"))
    ]


def main(client: Supabase | None = None, base_dir: Path = BASE_DIR, fixed_dir: Path = FIXED_DIR) -> int:
    items = plan_uploads(base_dir, fixed_dir)
    fixed_count = sum(1 for _, local in items if local.parent == fixed_dir)
    print(f"{len(items)} placeholders, {fixed_count} corrigidos")
    if not items:
        print(f"Nenhuma imagem em {base_dir}. Nada foi enviado.", file=sys.stderr)
        return 1

    client = client or Supabase.from_env()

    def progress(done: int) -> None:
        if done % 200 == 0:
            print(f"  {done}/{len(items)}")

    failed = upload_files(client, BUCKET, items, upsert=True, on_progress=progress)
    if failed:
        print(f"Falha em {len(failed)}:\n" + "\n".join(failed[:20]), file=sys.stderr)
        return 1
    print(f"Concluído: {len(items)} imagens em {BUCKET}/{PREFIX}/")
    return 0


if __name__ == "__main__":
    sys.exit(main())
