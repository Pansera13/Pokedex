"""
Cria (ou entra na) conta demo e grava na Pokédex dela a melhor carta da TCGdex de cada um dos 1025 Pokémon.
"Melhor" = set da geração mais recente; no empate fica o maior número na coleção (cartas especiais).

Uso: python scripts/populate_demo.py [email] [senha]
Sem argumentos usa demo@pokedex.com e a senha de DEMO_PASSWORD (variável de ambiente ou .env).
Requer: .env com VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY, e "Email Confirmations" desligado no Supabase Auth.
"""

from __future__ import annotations

import json
import sys
import time
from typing import Any, Callable
from urllib.parse import quote

from supabase_rest import NETWORK_ERRORS, ROOT, Supabase, SupabaseError, get_json, load_env

API = "https://api.tcgdex.net/v2"
DEMO_EMAIL = "demo@pokedex.com"
DEMO_NAME = "Demo Pokédex"
BATCH = 50
THROTTLE_SECONDS = 0.08  # pausa entre buscas para não sobrecarregar a TCGdex

# Prioridade da geração do set pelo prefixo do id da carta (maior = mais recente)
GEN_SCORE = {"sv": 8, "swsh": 7, "sm": 6, "xy": 5, "bw": 4, "hgss": 3, "dp": 2, "ex": 1}


def gen_score(card_id: str) -> int:
    card_id = card_id.lower()
    return next((score for prefix, score in GEN_SCORE.items() if card_id.startswith(prefix)), 0)


def local_number(card: dict[str, Any]) -> int:
    """Como o parseInt do JS: "123a" -> 123, "TG05" -> 0."""
    digits = ""
    for char in str(card.get("localId", "")):
        if not "0" <= char <= "9":
            break
        digits += char
    return int(digits) if digits else 0


def matches_pokemon(card_name: str, pokemon_name: str) -> bool:
    cn, pn = card_name.lower(), pokemon_name.lower()
    return cn == pn or cn.startswith(pn + " ") or cn.startswith(pn + "-")


def pick_best(cards: list[dict[str, Any]], pokemon_name: str) -> dict[str, Any] | None:
    matches = [c for c in cards if c.get("image") and matches_pokemon(c.get("name") or "", pokemon_name)]
    if not matches:
        return None
    return max(matches, key=lambda c: (gen_score(c["id"]), local_number(c)))


def card_row(pokemon_id: int, card: dict[str, Any], sets: dict[str, dict[str, Any]]) -> dict[str, Any]:
    set_id = card["id"][: len(card["id"]) - len(card["localId"]) - 1]
    card_set = sets.get(set_id, {})
    official = (card_set.get("cardCount") or {}).get("official")
    return {
        "pokemon_id": pokemon_id,
        "image_url": f"{card['image']}/high.webp",
        "collection": card_set.get("name", set_id),
        "language": "EN",
        "rarity": None,
        "notes": f"{card['localId']}/{official if official is not None else '?'}",
        "is_featured": True,
    }


def api_fetch(path: str, fetch: Callable[[str], Any] = get_json) -> Any:
    """GET na TCGdex (get_json já tenta 3 vezes). 404 ou falha em todas as tentativas devolve None e segue."""
    try:
        return fetch(f"{API}{path}")
    except (*NETWORK_ERRORS, ValueError):
        return None


def connect(client: Supabase, email: str, password: str) -> bool:
    print("Conectando à conta demo… ", end="", flush=True)
    try:
        client.sign_in(email, password)
    except SupabaseError:
        print("conta não existe, criando… ", end="", flush=True)
        try:
            session = client.sign_up(email, password, {"display_name": DEMO_NAME})
        except SupabaseError as error:
            print(f"\nErro: {error}", file=sys.stderr)
            return False
        if session is None:
            print('\nSem sessão — confirme que "Email Confirmations" está desabilitado no Supabase Auth Settings.',
                  file=sys.stderr)
            return False
    print(f"OK ({email})")
    return True


def find_cards(pokemon: list[dict[str, Any]], sets: dict[str, dict[str, Any]]) -> list[dict[str, Any]]:
    rows = []
    print(f"\nBuscando melhor carta para {len(pokemon)} Pokémon:\n")
    for index, p in enumerate(pokemon, start=1):
        print(f"\r[{index:4}/{len(pokemon)}] {p['name']:<20} ", end="", flush=True)
        results = api_fetch(f"/en/cards?name={quote(p['name'], safe='')}")
        best = pick_best(results, p["name"]) if results else None
        if best:
            rows.append(card_row(p["id"], best, sets))
        time.sleep(THROTTLE_SECONDS)
    print(f"\n\nEncontradas: {len(rows)}/{len(pokemon)} cartas")
    return rows


def insert_in_batches(client: Supabase, rows: list[dict[str, Any]]) -> int:
    print("Inserindo no Supabase…")
    inserted = 0
    for start in range(0, len(rows), BATCH):
        batch = rows[start:start + BATCH]
        try:
            client.insert("cards", batch)
            inserted += len(batch)
        except SupabaseError as error:
            print(f"\nErro no lote {start}–{start + BATCH}: {error}", file=sys.stderr)
        print(f"\r{inserted}/{len(rows)} inseridas", end="", flush=True)
    return inserted


def main(argv: list[str] | None = None) -> int:
    args = sys.argv[1:] if argv is None else argv
    email = args[0] if args else DEMO_EMAIL
    password = args[1] if len(args) > 1 else load_env().get("DEMO_PASSWORD", "")
    if not password:
        print("Informe a senha: python scripts/populate_demo.py email senha (ou DEMO_PASSWORD no .env)",
              file=sys.stderr)
        return 1

    pokemon = json.loads((ROOT / "src" / "data" / "pokemon.json").read_text(encoding="utf-8"))
    client = Supabase.from_env()
    if not connect(client, email, password):
        return 1

    print("Baixando lista de coleções TCGdex… ", end="", flush=True)
    sets = {s["id"]: s for s in api_fetch("/en/sets") or []}
    print(f"{len(sets)} coleções")

    rows = find_cards(pokemon, sets)
    inserted = insert_in_batches(client, rows)
    print(f"\n\nConcluído! {inserted} cartas adicionadas à conta {email}")
    return 0 if inserted == len(rows) else 1


if __name__ == "__main__":
    sys.exit(main())
