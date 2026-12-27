"""
Gera src/data/pokemon.json com id, name, region, generation e types dos 1025 Pokémon.
Nomes vêm da PokéAPI; região e geração saem do número da Pokédex.
Os tipos já gravados no arquivo são mantidos; só Pokémon sem tipos consultam a PokéAPI (1 pedido cada).

Uso: python scripts/fetch_pokemon.py [--out caminho.json]
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path
from typing import Any, Callable

from supabase_rest import NETWORK_ERRORS, get_json

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_OUT = ROOT / "src" / "data" / "pokemon.json"
API = "https://pokeapi.co/api/v2"
TOTAL = 1025

# Último número da Pokédex de cada região, na ordem das gerações (Kanto = geração 1)
REGIONS = [
    ("Kanto", 151), ("Johto", 251), ("Hoenn", 386), ("Sinnoh", 493), ("Unova", 649),
    ("Kalos", 721), ("Alola", 809), ("Galar", 905), ("Paldea", TOTAL),
]

FetchJson = Callable[[str], Any]


def get_generation(pokemon_id: int) -> int:
    for generation, (_, last) in enumerate(REGIONS, start=1):
        if pokemon_id <= last:
            return generation
    return len(REGIONS)


def get_region(pokemon_id: int) -> str:
    return REGIONS[get_generation(pokemon_id) - 1][0]


def capitalize(name: str) -> str:
    """"mr-mime" -> "Mr Mime" (mesmo formato dos nomes já usados no app)."""
    return " ".join(part[:1].upper() + part[1:] for part in name.split("-"))


def build_pokemon(api_names: list[str], existing: dict[int, dict[str, Any]], fetch: FetchJson) -> list[dict[str, Any]]:
    result = []
    for index, api_name in enumerate(api_names, start=1):
        types = existing.get(index, {}).get("types")
        if not types:
            detail = fetch(f"{API}/pokemon/{index}")
            if not detail:
                raise ValueError(f"A PokéAPI não tem dados do Pokémon #{index}")
            types = [t["type"]["name"] for t in sorted(detail["types"], key=lambda t: t["slot"])]
        result.append({
            "id": index,
            "name": capitalize(api_name),
            "region": get_region(index),
            "generation": get_generation(index),
            "types": types,
        })
    return result


def to_json(pokemon: list[dict[str, Any]]) -> str:
    """Um Pokémon por bloco, com a lista de tipos numa linha só (formato atual do arquivo)."""
    blocks = []
    for p in pokemon:
        fields = [f"    {json.dumps(key)}: {json.dumps(value, ensure_ascii=False)}" for key, value in p.items()]
        blocks.append("  {\n" + ",\n".join(fields) + "\n  }")
    return "[\n" + ",\n".join(blocks) + "\n]\n"


def read_existing(path: Path) -> dict[int, dict[str, Any]]:
    if not path.exists():
        return {}
    return {p["id"]: p for p in json.loads(path.read_text(encoding="utf-8"))}


def write_atomic(path: Path, text: str) -> None:
    """Grava num .tmp e troca de uma vez: uma interrupção não deixa o pokemon.json pela metade."""
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(text, encoding="utf-8", newline="\n")
    os.replace(tmp, path)


def main(argv: list[str] | None = None, fetch: FetchJson = get_json) -> int:
    parser = argparse.ArgumentParser(description="Gera src/data/pokemon.json a partir da PokéAPI.")
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT)
    args = parser.parse_args(argv)

    print(f"Buscando lista de {TOTAL} Pokémon da PokéAPI...")
    try:
        listing = fetch(f"{API}/pokemon?limit={TOTAL}&offset=0") or {}
        names = [p["name"] for p in listing.get("results", [])]
        if len(names) != TOTAL:
            print(f"Esperava {TOTAL} Pokémon, a PokéAPI devolveu {len(names)}. Nada foi gravado.", file=sys.stderr)
            return 1
        # Os tipos atuais vêm do próprio arquivo de saída (ou de src/data/pokemon.json, se a saída ainda não existe)
        existing = read_existing(args.out) or read_existing(DEFAULT_OUT)
        pokemon = build_pokemon(names, existing, fetch)
    except (*NETWORK_ERRORS, ValueError) as error:
        print(f"Erro: {error}. Nada foi gravado.", file=sys.stderr)
        return 1

    write_atomic(args.out, to_json(pokemon))

    first, last = pokemon[0], pokemon[-1]
    print(f"Salvo em {args.out}")
    print(f"Total: {len(pokemon)} Pokémon")
    print(f"Primeiro: #{first['id']} {first['name']} ({first['region']})")
    print(f"Último:   #{last['id']} {last['name']} ({last['region']})")
    print(f"Regiões: {', '.join(dict.fromkeys(p['region'] for p in pokemon))}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
