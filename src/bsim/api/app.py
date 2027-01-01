"""FastAPI app factory and startup loading (DESIGN.md §10, ARCHITECTURE.md §6).

`create_app(cfg)` loads everything before returning, so `bsim serve` fails fast (exit 1) on a
missing DB or embedding file:
- `results.sqlite`, opened read-only; requests borrow connections from a small pool
  (`ServeState.acquire` / `release`, at most `serve.sqlite_pool` kept idle) so each connection's
  page cache outlives the request;
- the final semantic system's verse matrix, memory-mapped (`meta.embeddings`), plus its CSLS
  hubness when the system is a `*_csls` one (cached under `paths.artifacts/serve.cache_dir`);
- the final encoder (fp32, `serve.device` with CPU fallback) for `/search`, loaded on a background
  thread (its imports dominate startup): everything else serves at once, semantic / fused search
  waits for it, and a failed load makes those searches 503;
- the surface-form BM25 index for lexical `/search` (cached next to the hubness, pinned to the DB
  file), loaded on a background thread too; a lexical search waits for it (a second or two).

`/structure/{unit}` responses are kept in a bounded in-memory LRU (`serve.structure_cache`); they
are deterministic for a given DB. Query embeddings of `/search` are cached the same way
(`serve.search.query_cache`). Connections use a `serve.sqlite_cache_mb` page cache and mmap.
Responses of at least `serve.gzip_min_bytes` are gzipped, and GET `/api` responses carry
`Cache-Control: max-age=serve.api_max_age` and a weak ETag of the build (the DB's build time, the
encoder and the server's start: an answer only changes when one of them does), so a browser's
revalidation is a 304 that skips the handler; the routes whose answers change while the server
runs (`NO_STORE_PATHS`) are `no-store` instead (hashed viewer assets are cached as immutable).

The production viewer build (`paths.web_dist`) is served at `/` when present; any non-`/api` path
without a file falls back to its `index.html` (client-side routes). The build's service worker
(the offline app, DESIGN.md §11.1) and the page are `no-cache`, so a new build is found at once,
and its manifest is served as `application/manifest+json`. A path no file system can hold (an
attack scan's address of thousands of characters) is a 404.

A handler's unexpected error is answered inside the app (`CrashGuard`), so the server keeps the
connection open: a proxy in front may already be reusing it for another visitor's request.

Tests pass a stub `encoder` instead of loading the model.
"""

from __future__ import annotations

import hashlib
import json
import logging
import mimetypes
import queue
import sqlite3
import threading
import time
from collections import OrderedDict
from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any
from urllib.parse import quote

import numpy as np
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import (
    FileResponse,
    HTMLResponse,
    JSONResponse,
    PlainTextResponse,
    Response,
    StreamingResponse,
)
from fastapi.staticfiles import StaticFiles
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from bsim.api import queries
from bsim.api.addresses import Addresses
from bsim.api.closeness import Closeness
from bsim.api.heads import Cards, Heads
from bsim.api.patterns import WordTable
from bsim.api.search import (
    BackgroundEncoder,
    Encoder,
    OffEncoder,
    StEncoder,
    SurfaceIndex,
    load_hubness,
    load_surface_index,
)
from bsim.api.workbench import DomainTable
from bsim.config import resolve_path
from bsim.retrieve.topk import CSLS_SUFFIX, get_device
from bsim.store.db import connect_readonly

Log = Callable[[str], None]

# GET routes whose answers change while the server runs (your labels and notebook, the encoder's
# state, a unit's label count): `no-store`, never an ETag
NO_STORE_PATHS = ("/api/labels", "/api/notebook", "/api/meta", "/api/dossier/")
NO_STORE = {"Cache-Control": "no-store"}
# the viewer's files a browser must ask for again each time: the page and the service worker
REVALIDATE = {"Cache-Control": "no-cache"}
mimetypes.add_type("application/manifest+json", ".webmanifest")


class LruCache:
    """A small thread-safe LRU (sync handlers run on FastAPI's thread pool)."""

    def __init__(self, size: int):
        self.size = size
        self._items: OrderedDict[Any, Any] = OrderedDict()
        self._lock = threading.Lock()

    def get(self, key: Any) -> Any | None:
        with self._lock:
            if key not in self._items:
                return None
            self._items.move_to_end(key)
            return self._items[key]

    def put(self, key: Any, value: Any) -> None:
        if self.size <= 0:
            return
        with self._lock:
            self._items[key] = value
            self._items.move_to_end(key)
            while len(self._items) > self.size:
                self._items.popitem(last=False)


class Deferred:
    """A value built on a daemon thread; reading an attribute waits for it (and raises what the
    build raised). Stands in for the surface index, so lexical search waits a moment at startup
    instead of the whole server."""

    def __init__(self, name: str, build: Callable[[], Any], done: Callable[[Any], None]):
        self._ready = threading.Event()
        self._value: Any = None
        self._error: BaseException | None = None

        def run() -> None:
            try:
                self._value = build()
                done(self._value)
            except Exception as e:  # raised on use
                self._error = e
            finally:
                self._ready.set()

        threading.Thread(target=run, name=name, daemon=True).start()

    def get(self) -> Any:
        self._ready.wait()
        if self._error is not None:
            raise self._error
        return self._value

    def __getattr__(self, name: str) -> Any:
        return getattr(self.get(), name)


@dataclass
class ServeState:
    cfg: dict[str, Any]
    db_path: Path
    meta: dict[str, Any]
    n_verses: int
    emb: np.ndarray | None  # None: `serve.embeddings: false` (a public deploy)
    hubness: np.ndarray | None
    encoder: Encoder
    surface: SurfaceIndex | Deferred
    runtime: dict[str, Any] = field(default_factory=dict)
    structure_cache: LruCache = field(default_factory=lambda: LruCache(0))
    sequence_cache: LruCache = field(default_factory=lambda: LruCache(0))
    query_cache: LruCache = field(default_factory=lambda: LruCache(0))
    dossier_cache: LruCache = field(default_factory=lambda: LruCache(0))
    align_cache: LruCache = field(default_factory=lambda: LruCache(0))
    synopsis_cache: LruCache = field(default_factory=lambda: LruCache(0))
    pattern_cache: LruCache = field(default_factory=lambda: LruCache(0))
    workbench_cache: LruCache = field(default_factory=lambda: LruCache(0))
    _present: dict[str, bool] = field(default_factory=dict)
    _lemma_total: int | None = None
    _roots: queries.RootIndex | None = None
    _verse_books: np.ndarray | None = None
    _book_ids: frozenset[int] | None = None
    _verse_chapters: np.ndarray | None = None
    _addresses: Addresses | None = None
    _closeness: Closeness | None = None
    _closeness_lock: threading.Lock = field(default_factory=threading.Lock)
    _pool: queue.SimpleQueue = field(default_factory=queue.SimpleQueue)
    _words: WordTable | None = None
    _words_lock: threading.Lock = field(default_factory=threading.Lock)
    _domains: DomainTable | None = None
    _domains_lock: threading.Lock = field(default_factory=threading.Lock)

    def word_table(self) -> WordTable:
        """Every word's features for pattern search (`api/patterns.py`), built once (a few
        seconds; `serve.patterns.preload` starts it with the server)."""
        if self._words is None:
            with self._words_lock:
                if self._words is None:
                    conn = self.connect()
                    try:
                        self._words = WordTable.load(conn)
                    finally:
                        conn.close()
        return self._words

    def closeness(self, conn: sqlite3.Connection) -> Closeness:
        """How close the hits of a list are, in a word (`api/closeness.py`)."""
        if self._closeness is None:
            with self._closeness_lock:  # one object, with the weights it counts
                if self._closeness is None:
                    sql = "SELECT unit_type, count(*) FROM units GROUP BY unit_type"
                    self._closeness = Closeness(self.cfg["closeness"], dict(conn.execute(sql)))
        return self._closeness

    def warm_closeness(self) -> None:
        """Count the words' weights ahead of the first list (a second or two per unit type)."""
        conn = self.connect()
        try:
            for unit_type in self.cfg["closeness"]["levels"]:
                self.closeness(conn).weights(conn, unit_type)
        finally:
            conn.close()

    def domain_table(self) -> DomainTable:
        """Every word's SDBH domains for the workbench (`api/workbench.py`), in the word table's
        order, read once."""
        if self._domains is None:
            with self._domains_lock:  # not the word table's: the preload may hold that one
                if self._domains is None:
                    conn = self.connect()
                    try:
                        self._domains = DomainTable.load(conn)
                    finally:
                        conn.close()
        return self._domains

    def lemma_total(self, conn: sqlite3.Connection) -> int:
        """Corpus word count over lemmas (`queries.corpus_lemma_total`), read once."""
        if self._lemma_total is None:
            self._lemma_total = queries.corpus_lemma_total(conn)
        return self._lemma_total

    def roots(self, conn: sqlite3.Connection) -> queries.RootIndex:
        """Each lemma's root family and each root's corpus count (`queries.root_index`), read
        once; empty without `bsim roots`."""
        if self._roots is None:
            self._roots = queries.root_index(conn)
        return self._roots

    def present(self, conn: sqlite3.Connection, table: str) -> bool:
        """Whether a table has rows: an optional stage that did not run leaves it empty (read once
        per table; the DB is read-only)."""
        if table not in self._present:
            row = conn.execute(f"SELECT EXISTS (SELECT 1 FROM {table})").fetchone()
            self._present[table] = bool(row[0])
        return self._present[table]

    def connect(self) -> sqlite3.Connection:
        # FastAPI may close a sync dependency on another thread than it opened it on.
        conn = connect_readonly(self.db_path, check_same_thread=False)
        mb = self.cfg["serve"]["sqlite_cache_mb"]
        conn.execute(f"PRAGMA cache_size = -{mb * 1024}")
        conn.execute(f"PRAGMA mmap_size = {mb * 4 << 20}")
        conn.execute("PRAGMA query_only = 1")
        return conn

    @property
    def verse_books(self) -> np.ndarray:
        """book_id of every verse (by verse id), read once."""
        if self._verse_books is None:
            conn = self.connect()
            try:
                rows = conn.execute("SELECT book_id FROM verses ORDER BY verse_id").fetchall()
            finally:
                conn.close()
            self._verse_books = np.array([b for (b,) in rows], dtype=np.int64)
        return self._verse_books

    @property
    def book_ids(self) -> frozenset[int]:
        """The canon's books (a `book=` filter must name one), read once."""
        if self._book_ids is None:
            conn = self.connect()
            try:
                self._book_ids = frozenset(b for (b,) in conn.execute("SELECT book_id FROM books"))
            finally:
                conn.close()
        return self._book_ids

    @property
    def verse_chapters(self) -> np.ndarray:
        """chapter of every verse (by verse id), read once."""
        if self._verse_chapters is None:
            conn = self.connect()
            try:
                rows = conn.execute("SELECT chapter FROM verses ORDER BY verse_id").fetchall()
            finally:
                conn.close()
            self._verse_chapters = np.array([c for (c,) in rows], dtype=np.int64)
        return self._verse_chapters

    @property
    def addresses(self) -> Addresses:
        """The viewer's readable addresses (`api/addresses.py`), read once."""
        if self._addresses is None:
            conn = self.connect()
            try:
                self._addresses = Addresses(conn)
            finally:
                conn.close()
        return self._addresses

    def acquire(self) -> sqlite3.Connection:
        """An idle pooled connection, or a new one."""
        try:
            return self._pool.get_nowait()
        except queue.Empty:
            return self.connect()

    def release(self, conn: sqlite3.Connection) -> None:
        """Return a connection to the pool (closed instead when `serve.sqlite_pool` are idle)."""
        if self._pool.qsize() < self.cfg["serve"]["sqlite_pool"]:
            self._pool.put(conn)
        else:
            conn.close()


def _encoder_loader(cfg: dict[str, Any], base: str, device: str) -> Callable[[], Encoder]:
    spec = cfg["encoders"]["systems"].get(base)
    if spec is None:
        raise RuntimeError(f"semantic system {base!r} is not in encoders.systems")

    def load() -> Encoder:
        from bsim.embed.encoders import load_encoder

        return StEncoder(load_encoder(spec, cfg["text"]["max_seq_length"], device))

    return load


def load_state(cfg: dict[str, Any], encoder: Encoder | None = None, log: Log = print) -> ServeState:
    t0 = time.perf_counter()
    steps: dict[str, float] = {}

    def step(name: str, since: float) -> float:
        now = time.perf_counter()
        steps[name] = round(now - since, 2)
        return now

    serve, retrieval = cfg["serve"], cfg["retrieval"]
    db = resolve_path(cfg, "db")
    if not db.exists():
        raise RuntimeError(f"{db} missing; run `bsim build-db` first")
    conn = connect_readonly(db)
    try:
        meta = queries.meta(conn)
        n = queries.n_verses(conn)
    finally:
        conn.close()

    art = resolve_path(cfg, "artifacts")
    if serve["encoder"] and not serve["embeddings"]:
        raise RuntimeError("serve.encoder needs serve.embeddings (semantic search ranks them)")
    emb = None
    if serve["embeddings"]:
        emb_path = art / meta["embeddings"]
        if not emb_path.exists():
            raise RuntimeError(f"{emb_path} missing; run `bsim embed` for the semantic system")
        emb = np.load(emb_path, mmap_mode="r")
        if emb.shape[0] != n:
            raise RuntimeError(f"{emb_path} has {emb.shape[0]} rows, the DB has {n} verses")
        log(f"embeddings {emb_path.name}: {emb.shape[0]} x {emb.shape[1]} (memory-mapped)")
    else:
        log("embeddings off (serve.embeddings): no /compare, no semantic structure")
    t = step("db_and_embeddings", t0)

    # torch is imported for the encoder and its CSLS hubness only: with `serve.encoder: false`
    # the server runs without it (the public image, DEPLOY.md)
    device: Any = "none"
    hub = None
    if encoder is None and not serve["encoder"]:
        encoder = OffEncoder()
        log("query encoder off (serve.encoder): semantic and fused search answer 503")
    if serve["encoder"]:
        device = get_device(serve["device"])
        if encoder is None:
            # Importing sentence-transformers alone takes ~15-25 s: load it while the rest starts
            # and serves; semantic search waits for it.
            base = meta["semantic_system"].removesuffix(CSLS_SUFFIX)
            log(f"loading encoder {meta.get('semantic_encoder')} on {device} in the background")
            encoder = BackgroundEncoder(_encoder_loader(cfg, base, str(device)), log)
        if meta.get("semantic_csls"):
            hub = load_hubness(
                emb,
                emb_path,
                art / serve["cache_dir"],
                retrieval["csls_neighbors"],
                retrieval["chunk_size"],
                device,
            )
            log(f"CSLS hubness for {len(hub)} verses")
    t = step("hubness", t)

    s, bm = serve["search"], cfg["lexical"]["bm25"]

    def texts() -> list[str]:
        conn = connect_readonly(db)
        try:
            return [t for (t,) in conn.execute("SELECT text_plain FROM verses ORDER BY verse_id")]
        finally:
            conn.close()

    runtime: dict[str, Any] = {
        "device": str(device),
        "semantic_system": meta["semantic_system"],
        "encoder": meta.get("semantic_encoder"),
        "embeddings_shape": None if emb is None else list(emb.shape),
        "encoder_on": bool(serve["encoder"]),
        "personal": bool(serve["personal"]),
        "csls": hub is not None,
        "surface_terms": None,  # set when the surface index has loaded
        "started_at": time.time(),
    }

    def surface_loaded(index: SurfaceIndex) -> None:
        runtime["surface_terms"] = len(index.terms)
        log(f"surface BM25: {len(index.terms)} terms ({time.perf_counter() - t:.1f} s)")

    surface = Deferred(
        "surface-index",
        lambda: load_surface_index(
            texts, db, art / serve["cache_dir"], bm["k1"], bm["b"], s["min_root_letters"],
            s["bigrams"],
        ),
        surface_loaded,
    )  # fmt: skip
    runtime["startup_s"] = round(time.perf_counter() - t0, 2)
    runtime["startup_steps"] = steps
    parts = ", ".join(f"{k} {v} s" for k, v in steps.items())
    log(f"ready in {runtime['startup_s']:.1f} s ({parts}; surface index loading)")
    state = ServeState(
        cfg,
        db,
        meta,
        n,
        emb,
        hub,
        encoder,
        surface,
        runtime,
        structure_cache=LruCache(serve["structure_cache"]),
        sequence_cache=LruCache(serve["sequence_cache"]),
        dossier_cache=LruCache(serve["dossier_cache"]),
        align_cache=LruCache(serve["align"]["cache"]),
        synopsis_cache=LruCache(serve["synopsis"]["cache"]),
        query_cache=LruCache(serve["search"]["query_cache"]),
        pattern_cache=LruCache(serve["patterns"]["cache"]),
        workbench_cache=LruCache(serve["workbench"]["cache"]),
    )
    if cfg["closeness"]["preload"]:
        threading.Thread(target=state.warm_closeness, name="closeness", daemon=True).start()
    if serve["patterns"]["preload"]:
        threading.Thread(target=state.word_table, name="word-table", daemon=True).start()
    if cfg["labels"]["queue"]["preload"] and serve["personal"]:
        from bsim.api.label_queue import preload

        threading.Thread(
            target=preload,
            args=(cfg, state.db_path, state.connect),
            name="label-queue",
            daemon=True,
        ).start()
    return state


# Served as /sw.js on an address the site moved from: the offline app saved there would go on
# opening from the browser and never meet the redirect, so its update removes it.
RETIRED_WORKER = """self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
      .then(() => self.registration.unregister()),
  ),
)
"""


class MovedHosts:
    """Send the pages of the site's other addresses (`serve.moved_hosts`) to the same page of its
    main one (`serve.main_url`). A page already open there goes on working: its /api calls and
    /assets files are still answered, since a script may not follow them to another address."""

    def __init__(self, app: ASGIApp, main_url: str, hosts: list[str]) -> None:
        self.app, self.main_url = app, main_url.rstrip("/")
        self.hosts = {h.lower() for h in hosts}

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http" or scope["method"] not in ("GET", "HEAD"):
            await self.app(scope, receive, send)
            return
        host = dict(scope["headers"]).get(b"host", b"").decode("latin-1").split(":")[0].lower()
        path = scope["path"]
        if host not in self.hosts or path.startswith(("/api/", "/assets/")):
            await self.app(scope, receive, send)
            return
        if path == "/sw.js":
            response = Response(RETIRED_WORKER, media_type="text/javascript", headers=REVALIDATE)
        else:
            raw = scope.get("raw_path") or quote(path).encode()
            query = scope["query_string"]
            to = (
                self.main_url
                + raw.decode("latin-1")
                + ("?" + query.decode("latin-1") if query else "")
            )
            response = Response(
                status_code=301, headers={"Location": to, "Cache-Control": "public, max-age=3600"}
            )
        await response(scope, receive, send)


class CrashGuard:
    """Answers an unexpected error with a plain 500 and logs its traceback. Starlette raises the
    error again after its own 500, and uvicorn then closes the connection: a proxy that had reused
    it for the next request answers that visitor with a 502. An error after the response began is
    still raised, since closing is the only way to say that the body is cut short."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        started = False

        async def send_on(message: Message) -> None:
            nonlocal started
            started = started or message["type"] == "http.response.start"
            await send(message)

        try:
            await self.app(scope, receive, send_on)
        except Exception:
            if started:
                raise
            logging.getLogger("uvicorn.error").exception("error on %.200s", scope["path"])
            await PlainTextResponse("Internal Server Error", status_code=500)(scope, receive, send)


def create_app(
    cfg: dict[str, Any],
    *,
    state: ServeState | None = None,
    encoder: Encoder | None = None,
    log: Log = print,
) -> FastAPI:
    from bsim.api.routes import router

    app = FastAPI(title="bible-similarity", version="0.1.0")
    app.state.serve = state or load_state(cfg, encoder=encoder, log=log)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=cfg["serve"]["cors_origins"],
        allow_methods=["GET", "POST", "PUT", "DELETE"],  # writes: /labels and /notebook only
        allow_headers=["*"],
        expose_headers=["Server-Timing", "X-Total-Count", "Retry-After"],
    )

    app.add_middleware(GZipMiddleware, minimum_size=cfg["serve"]["gzip_min_bytes"])
    max_age = cfg["serve"]["api_max_age"]
    serve = app.state.serve
    build = json.dumps([serve.meta.get("built_at"), serve.meta.get("semantic_encoder"),
                        serve.runtime.get("started_at")])  # fmt: skip
    etag = f'W/"{hashlib.sha256(build.encode()).hexdigest()[:16]}"'

    @app.middleware("http")
    async def server_timing(request: Request, call_next):
        t0 = time.perf_counter()
        path = request.url.path
        cacheable = (
            request.method == "GET" and path.startswith("/api/")
            and not path.startswith(NO_STORE_PATHS)
        )  # fmt: skip
        if cacheable and etag in request.headers.get("if-none-match", ""):
            response = Response(status_code=304, headers={"ETag": etag})  # the handler is skipped
        else:
            response = await call_next(request)
        if path.startswith("/api/"):  # a search engine may read it to run the viewer, not list it
            response.headers["X-Robots-Tag"] = "noindex"
        response.headers["Server-Timing"] = f"app;dur={(time.perf_counter() - t0) * 1000:.1f}"
        if request.method == "GET" and response.status_code == 200:
            if path.startswith(NO_STORE_PATHS):
                response.headers.update(NO_STORE)
            elif path.startswith("/api/"):
                response.headers.setdefault("Cache-Control", f"public, max-age={max_age}")
                response.headers["ETag"] = etag
            elif path.startswith("/assets/"):  # content-hashed file names
                response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
        return response

    @app.exception_handler(sqlite3.OperationalError)
    async def missing_table(request: Request, exc: sqlite3.OperationalError) -> JSONResponse:
        """A DB built before a stage's table existed: `stage_missing` (as a stage that did not
        run) rather than a bare 500; any other database error stays a 500."""
        msg = str(exc)
        if not msg.startswith("no such table: "):
            log(f"database error on {request.url.path}: {msg}")
            return JSONResponse({"detail": "database error"}, status_code=500)
        table = msg.removeprefix("no such table: ")
        stage = _table_stages().get(table, table)
        detail = {"code": "stage_missing", "stage": stage,
                  "message": f"not in this build (table {table}): run `bsim build-db`"}  # fmt: skip
        return JSONResponse({"detail": detail}, status_code=503)

    if cfg["serve"]["main_url"] and cfg["serve"]["moved_hosts"]:
        app.add_middleware(
            MovedHosts, main_url=cfg["serve"]["main_url"], hosts=cfg["serve"]["moved_hosts"]
        )
    app.add_middleware(CrashGuard)  # last added = outermost: it also covers the ones above
    app.include_router(router)
    _mount_web(app, resolve_path(cfg, "web_dist"), log)
    return app


def _table_stages() -> dict[str, str]:
    from bsim.api.routes._common import TABLE_STAGES

    return TABLE_STAGES


def _mount_web(app: FastAPI, dist: Path, log: Log) -> None:
    """Serve the production viewer build: files under `dist`, `index.html` for client routes."""
    index = dist / "index.html"
    if not index.exists():
        log(f"{dist} missing; run `npm run build` in web/ for the viewer (serving the API only)")
        return
    root = dist.resolve()
    app.mount("/assets", StaticFiles(directory=dist / "assets", check_dir=False), name="assets")

    state: ServeState = app.state.serve
    serve = state.cfg["serve"]
    heads = Heads(dist, state.addresses, serve["main_url"], serve["personal"])
    cards = Cards(heads, LruCache(serve["card_cache"]))

    @app.api_route("/robots.txt", methods=["GET", "HEAD"], include_in_schema=False)
    def robots() -> Response:
        return Response(heads.robots(), media_type="text/plain")

    @app.api_route("/sitemap.xml", methods=["GET", "HEAD"], include_in_schema=False)
    @app.api_route("/sitemaps/{name}.xml", methods=["GET", "HEAD"], include_in_schema=False)
    def sitemap(name: str | None = None) -> Response:
        lines = heads.sitemap(name)
        if lines is None:
            raise HTTPException(status_code=404, detail="Not Found")
        return StreamingResponse(lines, media_type="application/xml")

    @app.api_route("/cards/{path:path}.png", methods=["GET", "HEAD"], include_in_schema=False)
    def card(path: str) -> Response:
        """The picture of a shared link (D175): of a passage that exists, so nobody can have the
        site draw words of their own."""
        conn = state.acquire()
        try:
            png = cards.draw(conn, path)
        finally:
            state.release(conn)
        if png is None:
            raise HTTPException(status_code=404, detail="Not Found")
        return Response(
            png, media_type="image/png", headers={"Cache-Control": "public, max-age=86400"}
        )

    @app.api_route("/{path:path}", methods=["GET", "HEAD"], include_in_schema=False)
    def spa(path: str, request: Request) -> Response:
        if path == "api" or path.startswith("api/"):
            raise HTTPException(status_code=404, detail="Not Found")
        try:
            f = (root / path).resolve()
            found = bool(path) and f.is_file() and f.is_relative_to(root)
        except (OSError, ValueError):  # a name too long for the file system, or a null byte
            raise HTTPException(status_code=404, detail="Not Found") from None
        if found:
            again = f.name in ("sw.js", "index.html")
            return FileResponse(f, headers=REVALIDATE if again else None)
        to = state.addresses.redirect(path, request.url.query)
        if to is not None:  # the page has a readable address (D174)
            return Response(
                status_code=301, headers={"Location": to, "Cache-Control": "public, max-age=3600"}
            )
        heads.refresh()
        if heads.texts is None:
            return FileResponse(index, headers=REVALIDATE)
        parts = [p for p in path.split("/") if p]
        loc = "en" if parts and parts[0] == "en" else "he"
        conn = state.acquire()
        try:
            page = heads.page(conn, parts[1:] if loc == "en" else parts, request.url.query, loc)
        finally:
            state.release(conn)
        html = heads.html(page, loc, str(request.base_url))
        return HTMLResponse(html, status_code=page.status, headers=REVALIDATE)

    log(f"viewer: {dist}")
