"""
Acesso mínimo ao Supabase (Auth, tabelas e Storage) só com a biblioteca padrão do Python.
Usado pelos scripts de manutenção; lê VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY do .env do projeto.
"""

from __future__ import annotations

import http.client
import json
import os
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any, Callable
from urllib.error import HTTPError
from urllib.parse import quote
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parent.parent

# (método, url, cabeçalhos, corpo) -> (status, corpo). Trocado nos testes por uma resposta falsa.
Transport = Callable[[str, str, dict[str, str], bytes | None], tuple[int, bytes]]


class SupabaseError(Exception):
    pass


# Queda de conexão, tempo esgotado, resposta cortada (URLError e TimeoutError também são OSError)
NETWORK_ERRORS = (OSError, http.client.HTTPException)


def load_env(path: Path = ROOT / ".env") -> dict[str, str]:
    """Lê um .env simples (CHAVE=valor, # comentário). Variáveis já definidas no sistema têm prioridade."""
    values: dict[str, str] = {}
    if path.exists():
        for line in path.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            values[key.strip()] = value.strip().strip("'\"")
    return {**values, **os.environ}


# A PokéAPI recusa (403) o User-Agent padrão do urllib
USER_AGENT = "pokedex-tcg-scripts/1.0"


def get_json(url: str, retries: int = 3, pause: float = 0.8) -> Any:
    """GET de uma API pública. 404 vira None. Falha de rede, 429 e 5xx tentam de novo; depois sobe o erro."""
    last: Exception | None = None
    for attempt in range(retries):
        try:
            with urlopen(Request(url, headers={"User-Agent": USER_AGENT}), timeout=60) as response:
                return json.load(response)
        except HTTPError as error:
            if error.code == 404:
                return None
            if error.code != 429 and error.code < 500:
                raise
            last = error
        except (*NETWORK_ERRORS, ValueError) as error:
            last = error
        if attempt < retries - 1:
            time.sleep(pause * (attempt + 1))
    assert last is not None
    raise last


def urllib_transport(method: str, url: str, headers: dict[str, str], body: bytes | None) -> tuple[int, bytes]:
    request = Request(url, data=body, headers={"User-Agent": USER_AGENT, **headers}, method=method)
    try:
        with urlopen(request, timeout=60) as response:
            return response.status, response.read()
    except HTTPError as error:
        return error.code, error.read()
    except NETWORK_ERRORS as error:
        raise SupabaseError(f"Falha de rede: {error}") from error


def _error_message(status: int, body: bytes) -> str:
    try:
        data = json.loads(body or b"{}")
    except ValueError:
        return f"HTTP {status}"
    if isinstance(data, dict):
        for key in ("error_description", "msg", "message", "error"):
            if data.get(key):
                return str(data[key])
    return f"HTTP {status}"


class Supabase:
    def __init__(self, url: str, key: str, transport: Transport = urllib_transport):
        if not url or not key:
            raise SupabaseError("Faltam VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no .env")
        self.url = url.rstrip("/")
        self.key = key
        self.token = key  # sem login, o próprio anon key vai no Authorization
        self.transport = transport

    @classmethod
    def from_env(cls, transport: Transport = urllib_transport) -> "Supabase":
        env = load_env()
        return cls(env.get("VITE_SUPABASE_URL", ""), env.get("VITE_SUPABASE_ANON_KEY", ""), transport)

    def _call(self, method: str, path: str, *, json_body: Any = None, raw: bytes | None = None,
              headers: dict[str, str] | None = None) -> Any:
        all_headers = {"apikey": self.key, "Authorization": f"Bearer {self.token}", **(headers or {})}
        body = raw
        if json_body is not None:
            body = json.dumps(json_body).encode("utf-8")
            all_headers["Content-Type"] = "application/json"
        status, response = self.transport(method, f"{self.url}{path}", all_headers, body)
        if status >= 400:
            raise SupabaseError(_error_message(status, response))
        try:
            return json.loads(response) if response.strip() else None
        except ValueError as error:
            raise SupabaseError(f"Resposta inválida do Supabase em {path}") from error

    # Auth ------------------------------------------------------------------
    def sign_in(self, email: str, password: str) -> dict[str, Any]:
        session = self._call("POST", "/auth/v1/token?grant_type=password",
                             json_body={"email": email, "password": password})
        self.token = session["access_token"]
        return session

    def sign_up(self, email: str, password: str, metadata: dict[str, Any] | None = None) -> dict[str, Any] | None:
        """Cria a conta. Devolve a sessão, ou None se o projeto exige confirmar o e-mail."""
        data = self._call("POST", "/auth/v1/signup",
                          json_body={"email": email, "password": password, "data": metadata or {}})
        if not data or not data.get("access_token"):
            return None
        self.token = data["access_token"]
        return data

    # Tabelas ---------------------------------------------------------------
    def insert(self, table: str, rows: list[dict[str, Any]]) -> None:
        self._call("POST", f"/rest/v1/{table}", json_body=rows, headers={"Prefer": "return=minimal"})

    # Storage ---------------------------------------------------------------
    def list_objects(self, bucket: str, prefix: str = "", limit: int = 1000, offset: int = 0) -> list[dict[str, Any]]:
        return self._call("POST", f"/storage/v1/object/list/{bucket}",
                          json_body={"prefix": prefix, "limit": limit, "offset": offset,
                                     "sortBy": {"column": "name", "order": "asc"}}) or []  # ordem fixa para paginar

    def remove_objects(self, bucket: str, names: list[str]) -> list[dict[str, Any]]:
        return self._call("DELETE", f"/storage/v1/object/{bucket}", json_body={"prefixes": names}) or []

    def upload(self, bucket: str, path: str, data: bytes, content_type: str, upsert: bool = False) -> None:
        self._call("POST", f"/storage/v1/object/{bucket}/{quote(path)}", raw=data,
                   headers={"Content-Type": content_type, "x-upsert": "true" if upsert else "false",
                            "Cache-Control": "max-age=3600"})  # mesmo padrão do supabase-js

    def public_url(self, bucket: str, path: str) -> str:
        return f"{self.url}/storage/v1/object/public/{bucket}/{quote(path)}"


def upload_files(client: Supabase, bucket: str, files: list[tuple[str, Path]], *, upsert: bool,
                 workers: int = 10, on_progress: Callable[[int], None] | None = None) -> list[str]:
    """Envia (caminho no bucket, arquivo local) em paralelo. Devolve as falhas como "nome: motivo"."""
    def send(item: tuple[str, Path]) -> str | None:
        remote, local = item
        try:
            client.upload(bucket, remote, local.read_bytes(), "image/png", upsert=upsert)
            return None
        except Exception as error:  # uma falha não derruba os outros envios nem perde a lista de falhas
            return f"{remote}: {error}"

    failed: list[str] = []
    with ThreadPoolExecutor(max_workers=workers) as pool:
        for done, result in enumerate(pool.map(send, files), start=1):
            if result:
                failed.append(result)
            if on_progress:
                on_progress(done)
    return failed
