"""Testes dos scripts de manutenção (sem rede: Supabase e APIs são respostas falsas).
Uso: npm run test:py   (ou: python -m unittest discover -s scripts/tests -t scripts)
"""

from __future__ import annotations

import io
import json
import tempfile
import unittest
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError, URLError

import fetch_pokemon
import populate_demo
import replace_placeholders
import upload_placeholders
import upload_placeholders_v2
from supabase_rest import Supabase, SupabaseError, get_json, load_env, upload_files


class FakeTransport:
    """Guarda cada chamada e responde pela regra (método, trecho da URL) -> (status, corpo JSON)."""

    def __init__(self, routes=None, default=(200, b"")):
        self.routes = routes or []
        self.default = default
        self.calls = []

    def __call__(self, method, url, headers, body):
        self.calls.append((method, url, headers, body))
        for route_method, fragment, response in self.routes:
            if method == route_method and fragment in url:
                return response(url, body) if callable(response) else response
        return self.default


def client(transport):
    return Supabase("https://x.supabase.co/", "anon", transport)


def quiet(fn, *args, **kwargs):
    with redirect_stdout(io.StringIO()), redirect_stderr(io.StringIO()):
        return fn(*args, **kwargs)


def make_pngs(folder: Path, names):
    folder.mkdir(parents=True, exist_ok=True)
    for name in names:
        (folder / name).write_bytes(b"png:" + name.encode())


def uploads_of(transport):
    return [c for c in transport.calls if c[0] == "POST" and "/object/list/" not in c[1]]


class EnvTests(unittest.TestCase):
    def test_reads_values_ignoring_comments_and_quotes(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / ".env"
            path.write_text("# chaves\nTESTE_URL=https://a.co\nTESTE_KEY='k=1'\n\nlixo\n", encoding="utf-8")
            env = load_env(path)
        self.assertEqual(env["TESTE_URL"], "https://a.co")
        self.assertEqual(env["TESTE_KEY"], "k=1")  # só o primeiro = separa

    def test_system_variable_wins_over_file(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / ".env"
            path.write_text("TESTE_URL=arquivo\n", encoding="utf-8")
            with patch.dict("os.environ", {"TESTE_URL": "sistema"}):
                self.assertEqual(load_env(path)["TESTE_URL"], "sistema")


class SupabaseTests(unittest.TestCase):
    def test_requires_url_and_key(self):
        with self.assertRaises(SupabaseError):
            Supabase("", "", FakeTransport())

    def test_sign_in_uses_the_session_token_afterwards(self):
        t = FakeTransport([("POST", "/auth/v1/token", (200, b'{"access_token": "jwt"}'))])
        sb = client(t)
        sb.sign_in("a@b.co", "s")
        sb.insert("cards", [{"pokemon_id": 1}])
        method, url, headers, body = t.calls[1]
        self.assertEqual((method, url), ("POST", "https://x.supabase.co/rest/v1/cards"))
        self.assertEqual(headers["Authorization"], "Bearer jwt")
        self.assertEqual(headers["apikey"], "anon")
        self.assertEqual(headers["Prefer"], "return=minimal")
        self.assertEqual(json.loads(body), [{"pokemon_id": 1}])

    def test_error_message_comes_from_the_response(self):
        t = FakeTransport([("POST", "/auth/v1/token", (400, b'{"error_description": "Invalid login credentials"}'))])
        with self.assertRaisesRegex(SupabaseError, "Invalid login credentials"):
            client(t).sign_in("a@b.co", "errada")

    def test_sign_up_without_session_returns_none(self):
        t = FakeTransport([("POST", "/auth/v1/signup", (200, b'{"id": "u1", "email": "a@b.co"}'))])
        self.assertIsNone(client(t).sign_up("a@b.co", "s"))

    def test_upload_sends_bytes_with_upsert_header(self):
        t = FakeTransport()
        client(t).upload("placeholder-cards", "v2/1.png", b"abc", "image/png", upsert=True)
        method, url, headers, body = t.calls[0]
        self.assertEqual(url, "https://x.supabase.co/storage/v1/object/placeholder-cards/v2/1.png")
        self.assertEqual((headers["x-upsert"], headers["Content-Type"], body), ("true", "image/png", b"abc"))

    def test_network_failure_becomes_supabase_error(self):
        with patch("supabase_rest.urlopen", side_effect=URLError("sem internet")):
            with self.assertRaisesRegex(SupabaseError, "Falha de rede"):
                Supabase("https://x.supabase.co", "anon").insert("cards", [])

    def test_invalid_json_becomes_supabase_error(self):
        with self.assertRaises(SupabaseError):
            client(FakeTransport(default=(200, b"<html>"))).list_objects("b")

    def test_list_sorts_by_name_and_upload_sets_cache(self):
        t = FakeTransport(default=(200, b"[]"))
        sb = client(t)
        sb.list_objects("b", limit=10, offset=20)
        sb.upload("b", "1.png", b"x", "image/png")
        self.assertEqual(json.loads(t.calls[0][3]),
                         {"prefix": "", "limit": 10, "offset": 20, "sortBy": {"column": "name", "order": "asc"}})
        self.assertEqual(t.calls[1][2]["Cache-Control"], "max-age=3600")

    def test_get_json_retries_server_errors_and_returns_none_on_404(self):
        error_503 = HTTPError("u", 503, "x", {}, io.BytesIO(b""))
        ok = io.BytesIO(b'{"ok": true}')
        with patch("supabase_rest.time.sleep"), patch("supabase_rest.urlopen", side_effect=[error_503, ok]) as call:
            self.assertEqual(get_json("https://api"), {"ok": True})
        self.assertEqual(call.call_count, 2)
        with patch("supabase_rest.urlopen", side_effect=HTTPError("u", 404, "x", {}, io.BytesIO(b""))):
            self.assertIsNone(get_json("https://api"))

    def test_get_json_does_not_retry_client_errors(self):
        with patch("supabase_rest.urlopen", side_effect=HTTPError("u", 403, "x", {}, io.BytesIO(b""))) as call:
            with self.assertRaises(HTTPError):
                get_json("https://api")
        self.assertEqual(call.call_count, 1)

    def test_upload_files_collects_failures(self):
        t = FakeTransport([("POST", "/2.png", (403, b'{"message": "new row violates row-level security policy"}'))])
        with tempfile.TemporaryDirectory() as tmp:
            make_pngs(Path(tmp), ["1.png", "2.png"])
            failed = upload_files(client(t), "b", [(n, Path(tmp) / n) for n in ["1.png", "2.png"]], upsert=False)
        self.assertEqual(failed, ["2.png: new row violates row-level security policy"])


class FetchPokemonTests(unittest.TestCase):
    def test_region_and_generation_limits(self):
        cases = {1: ("Kanto", 1), 151: ("Kanto", 1), 152: ("Johto", 2), 809: ("Alola", 7),
                 810: ("Galar", 8), 905: ("Galar", 8), 906: ("Paldea", 9), 1025: ("Paldea", 9)}
        for pokemon_id, expected in cases.items():
            self.assertEqual((fetch_pokemon.get_region(pokemon_id), fetch_pokemon.get_generation(pokemon_id)), expected)

    def test_capitalize_matches_app_names(self):
        self.assertEqual(fetch_pokemon.capitalize("mr-mime"), "Mr Mime")
        self.assertEqual(fetch_pokemon.capitalize("nidoran-f"), "Nidoran F")
        self.assertEqual(fetch_pokemon.capitalize("bulbasaur"), "Bulbasaur")

    def test_keeps_existing_types_and_fetches_only_missing(self):
        requested = []

        def fetch(url):
            requested.append(url)
            return {"types": [{"slot": 2, "type": {"name": "poison"}}, {"slot": 1, "type": {"name": "grass"}}]}

        existing = {1: {"types": ["fire"]}}
        result = fetch_pokemon.build_pokemon(["charmander", "bulbasaur"], existing, fetch)
        self.assertEqual(result[0]["types"], ["fire"])
        self.assertEqual(result[1]["types"], ["grass", "poison"])  # ordem do slot
        self.assertEqual(requested, [f"{fetch_pokemon.API}/pokemon/2"])

    def test_json_format_keeps_types_on_one_line(self):
        text = fetch_pokemon.to_json([{"id": 1, "name": "Bulbasaur", "region": "Kanto", "generation": 1,
                                       "types": ["grass", "poison"]}])
        self.assertIn('    "types": ["grass", "poison"]\n  }\n]\n', text)
        self.assertEqual(json.loads(text)[0]["name"], "Bulbasaur")

    def test_missing_pokemon_detail_writes_nothing(self):
        def fetch(url):
            if "limit=" in url:
                return {"results": [{"name": f"p{i}"} for i in range(fetch_pokemon.TOTAL)]}
            return None  # 404

        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "p.json"
            with patch.object(fetch_pokemon, "DEFAULT_OUT", Path(tmp) / "nao-existe.json"):
                self.assertEqual(quiet(fetch_pokemon.main, ["--out", str(out)], fetch=fetch), 1)
            self.assertFalse(out.exists())

    def test_write_atomic_replaces_file_without_leftovers(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "p.json"
            out.write_text("antigo", encoding="utf-8")
            fetch_pokemon.write_atomic(out, "novo\n")
            self.assertEqual(out.read_text(encoding="utf-8"), "novo\n")
            self.assertEqual([f.name for f in Path(tmp).iterdir()], ["p.json"])

    def test_wrong_total_writes_nothing(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "p.json"
            code = quiet(fetch_pokemon.main, ["--out", str(out)], fetch=lambda url: {"results": [{"name": "a"}]})
            self.assertEqual(code, 1)
            self.assertFalse(out.exists())


class PopulateDemoTests(unittest.TestCase):
    def test_gen_score_by_prefix(self):
        self.assertEqual(populate_demo.gen_score("sv03.5-001"), 8)
        self.assertEqual(populate_demo.gen_score("SWSH1-1"), 7)
        self.assertEqual(populate_demo.gen_score("base1-4"), 0)

    def test_matches_pokemon_variants_but_not_other_names(self):
        self.assertTrue(populate_demo.matches_pokemon("Pikachu", "Pikachu"))
        self.assertTrue(populate_demo.matches_pokemon("Pikachu ex", "Pikachu"))
        self.assertTrue(populate_demo.matches_pokemon("Pikachu-GX", "Pikachu"))
        self.assertFalse(populate_demo.matches_pokemon("Pikachu's Friend", "Pika"))
        self.assertFalse(populate_demo.matches_pokemon("Raichu", "Pikachu"))

    def test_pick_best_prefers_recent_generation_then_higher_number(self):
        cards = [
            {"id": "sm1-50", "localId": "50", "name": "Pikachu", "image": "i1"},
            {"id": "sv1-10", "localId": "10", "name": "Pikachu", "image": "i2"},
            {"id": "sv2-200a", "localId": "200a", "name": "Pikachu ex", "image": "i3"},
            {"id": "sv9-999", "localId": "999", "name": "Pikachu", "image": None},  # sem imagem: fora
            {"id": "sv9-998", "localId": "998", "name": "Raichu", "image": "i5"},
        ]
        self.assertEqual(populate_demo.pick_best(cards, "Pikachu")["id"], "sv2-200a")
        self.assertIsNone(populate_demo.pick_best(cards, "Mew"))

    def test_card_row_uses_set_name_and_official_total(self):
        sets = {"sv03.5": {"name": "151", "cardCount": {"official": 165}}}
        row = populate_demo.card_row(25, {"id": "sv03.5-025", "localId": "025", "image": "https://a/x"}, sets)
        self.assertEqual(row, {"pokemon_id": 25, "image_url": "https://a/x/high.webp", "collection": "151",
                               "language": "EN", "rarity": None, "notes": "025/165", "is_featured": True})
        unknown = populate_demo.card_row(1, {"id": "zz-1", "localId": "1", "image": "i"}, {})
        self.assertEqual((unknown["collection"], unknown["notes"]), ("zz", "1/?"))

    def test_api_fetch_gives_none_on_network_failure(self):
        def fetch(url):
            raise ConnectionResetError("caiu")

        self.assertIsNone(populate_demo.api_fetch("/en/sets", fetch=fetch))

    def test_local_number_ignores_non_ascii_digits(self):
        self.assertEqual(populate_demo.local_number({"localId": "12²"}), 12)
        self.assertEqual(populate_demo.local_number({"localId": "TG05"}), 0)

    def test_connect_creates_account_when_sign_in_fails(self):
        t = FakeTransport([("POST", "/auth/v1/token", (400, b'{"msg": "Invalid login credentials"}')),
                           ("POST", "/auth/v1/signup", (200, b'{"access_token": "novo"}'))])
        sb = client(t)
        self.assertTrue(quiet(populate_demo.connect, sb, "demo@x.co", "s"))
        self.assertEqual(sb.token, "novo")
        self.assertEqual(json.loads(t.calls[1][3])["data"], {"display_name": populate_demo.DEMO_NAME})

    def test_connect_fails_without_session(self):
        t = FakeTransport([("POST", "/auth/v1/token", (400, b'{"msg": "x"}')),
                           ("POST", "/auth/v1/signup", (200, b'{"id": "u1"}'))])
        self.assertFalse(quiet(populate_demo.connect, client(t), "demo@x.co", "s"))

    def test_insert_in_batches_counts_only_saved_rows(self):
        def insert(url, body):
            return (500, b'{"message": "x"}') if json.loads(body)[0]["pokemon_id"] == 50 else (201, b"")

        t = FakeTransport([("POST", "/rest/v1/cards", insert)])
        rows = [{"pokemon_id": i} for i in range(120)]
        self.assertEqual(quiet(populate_demo.insert_in_batches, client(t), rows), 70)  # lotes 0, 50 (falha), 100
        self.assertEqual(len(t.calls), 3)

    def test_requires_password(self):
        with patch.object(populate_demo, "load_env", return_value={}):
            self.assertEqual(quiet(populate_demo.main, ["demo@x.co"]), 1)


class PlaceholderUploadTests(unittest.TestCase):
    def test_v2_uses_fixed_version_when_present(self):
        with tempfile.TemporaryDirectory() as tmp:
            base, fixed = Path(tmp) / "placeholders", Path(tmp) / "corrigidos"
            make_pngs(base, ["1.png", "2.png"])
            make_pngs(fixed, ["2.png"])
            (fixed / "2.png").write_bytes(b"corrigido")
            plan = upload_placeholders_v2.plan_uploads(base, fixed)
            self.assertEqual(plan, [("v2/1.png", base / "1.png"), ("v2/2.png", fixed / "2.png")])
            t = FakeTransport()
            self.assertEqual(quiet(upload_placeholders_v2.main, client(t), base, fixed), 0)
        sent = {url.split("/placeholder-cards/")[1]: body for _, url, _, body in t.calls}
        self.assertEqual(sent, {"v2/1.png": b"png:1.png", "v2/2.png": b"corrigido"})
        self.assertTrue(all(h["x-upsert"] == "true" for _, _, h, _ in t.calls))

    def test_v2_without_images_sends_nothing(self):
        with tempfile.TemporaryDirectory() as tmp:
            t = FakeTransport()
            self.assertEqual(quiet(upload_placeholders_v2.main, client(t), Path(tmp) / "x", Path(tmp) / "y"), 1)
        self.assertEqual(t.calls, [])

    def test_original_upload_stops_when_images_are_missing(self):
        with tempfile.TemporaryDirectory() as tmp:
            make_pngs(Path(tmp), ["1.png"])
            t = FakeTransport()
            self.assertEqual(quiet(upload_placeholders.main, client(t), Path(tmp)), 1)
        self.assertEqual(t.calls, [])

    def test_original_upload_sends_all_1025(self):
        with tempfile.TemporaryDirectory() as tmp:
            make_pngs(Path(tmp), [f"{i}.png" for i in range(1, 1026)])
            t = FakeTransport()
            self.assertEqual(quiet(upload_placeholders.main, client(t), Path(tmp)), 0)
        self.assertEqual(len(t.calls), 1025)


class ReplacePlaceholdersTests(unittest.TestCase):
    def test_stops_before_deleting_when_local_folder_is_incomplete(self):
        with tempfile.TemporaryDirectory() as tmp:
            make_pngs(Path(tmp), ["1.png"])
            t = FakeTransport()
            self.assertEqual(quiet(replace_placeholders.main, client(t), Path(tmp)), 1)
        self.assertEqual(t.calls, [])

    def test_lists_pages_skips_folders_deletes_and_uploads(self):
        page1 = [{"name": f"{i}.png", "id": str(i)} for i in range(1000)]
        page2 = [{"name": "v2", "id": None}, {"name": "x.png", "id": "x"}]
        pages = iter([page1, page2])
        removed = []

        def remove(url, body):
            names = json.loads(body)["prefixes"]
            removed.extend(names)
            return 200, json.dumps([{"name": n} for n in names]).encode()

        t = FakeTransport([("POST", "/object/list/", lambda url, body: (200, json.dumps(next(pages)).encode())),
                           ("DELETE", "/object/placeholder-cards", remove)])
        with tempfile.TemporaryDirectory() as tmp:
            make_pngs(Path(tmp), [f"{i}.png" for i in range(1, 1026)])
            self.assertEqual(quiet(replace_placeholders.main, client(t), Path(tmp)), 0)
        self.assertEqual(len(removed), 1001)
        self.assertNotIn("v2", removed)  # a pasta usada pelo app não é apagada
        self.assertEqual(len(uploads_of(t)), 1025)
        self.assertTrue(all(h["x-upsert"] == "false" for _, _, h, _ in uploads_of(t)))

    def test_stops_when_not_everything_was_deleted(self):
        listing = b'[{"name": "1.png", "id": "1"}, {"name": "2.png", "id": "2"}]'
        t = FakeTransport([("POST", "/object/list/", (200, listing)),
                           ("DELETE", "/object/placeholder-cards", (200, b'[{"name": "1.png"}]'))])
        with tempfile.TemporaryDirectory() as tmp:
            make_pngs(Path(tmp), [f"{i}.png" for i in range(1, 1026)])
            self.assertEqual(quiet(replace_placeholders.main, client(t), Path(tmp)), 1)
        self.assertEqual(uploads_of(t), [])


if __name__ == "__main__":
    unittest.main()
