import json
import os
import re
from dataclasses import dataclass
from typing import Dict, List, Tuple, Any, Optional
import xml.etree.ElementTree as ET

# -----------------------------
# Optional local semantic matcher (fallback)
# -----------------------------
try:
    from sentence_transformers import SentenceTransformer
    from sklearn.metrics.pairwise import cosine_similarity
    import numpy as np
    _SEMANTIC_AVAILABLE = True
except Exception:
    _SEMANTIC_AVAILABLE = False
    SentenceTransformer = None
    cosine_similarity = None
    np = None


def smart_capitalize(s: str) -> str:
    words = s.strip().split()
    return " ".join(w[:1].upper() + w[1:] for w in words)


def split_list_field(v) -> List[Any]:
    if v is None:
        return []
    if isinstance(v, list):
        return v
    if isinstance(v, str):
        # allow comma separated too
        return [p.strip() for p in v.split(",") if p.strip()]
    return []


# -----------------------------
# Local semantic matcher (fallback)
# -----------------------------

class SemanticMatcher:
    """
    Simple semantic similarity layer, used when Gemini is unavailable.
    similarity(a, b) -> float in [0,1]
    """

    def __init__(self, debug: bool = False):
        self.debug = debug
        self.model = None
        if _SEMANTIC_AVAILABLE:
            try:
                self.model = SentenceTransformer("paraphrase-MiniLM-L6-v2")
                if self.debug:
                    print("[SemanticMatcher] Using sentence-transformers model.")
            except Exception:
                self.model = None
                if self.debug:
                    print("[SemanticMatcher] sentence-transformers failed, using token overlap.")

    def similarity(self, a: str, b: str) -> float:
        a, b = a.strip(), b.strip()
        if not a or not b:
            return 0.0

        # Transformer-based cosine similarity
        if self.model is not None:
            emb = self.model.encode([a, b])
            sim = float(cosine_similarity([emb[0]], [emb[1]])[0][0])
            # cosine in [-1,1] -> [0,1]
            return (sim + 1.0) / 2.0

        # Fallback: Jaccard over tokens
        ta, tb = set(a.lower().split()), set(b.lower().split())
        if not ta or not tb:
            return 0.0
        return len(ta & tb) / len(ta | tb)


# -----------------------------
# Gemini-based semantic engine (optional)
# -----------------------------

class LLMSemantic:
    """
    Wraps Gemini for scoring (process, candidate) pairs.
    Falls back to SemanticMatcher if Gemini is unavailable.
    """

    def __init__(self, fallback: SemanticMatcher, model_name: str = "gemini-2.5-flash", debug: bool = False):
        self.debug = debug
        self.fallback = fallback
        self.enabled = False
        self.model = None

        try:
            import google.generativeai as genai  # type: ignore
            api_key = os.environ.get("GEMINI_API_KEY", "").strip()
            if not api_key:
                raise RuntimeError("GEMINI_API_KEY not set")

            genai.configure(api_key=api_key)
            self.model = genai.GenerativeModel(model_name)
            self.enabled = True
            if self.debug:
                print("[LLM] Gemini enabled for semantic scoring.")
        except Exception as e:
            self.enabled = False
            self.model = None
            if self.debug:
                print(f"[LLM] Gemini disabled → using local similarity. Reason: {e}")

    @staticmethod
    def _first_number(text: str) -> Optional[float]:
        m = re.search(r"[-+]?\d*\.?\d+(?:[eE][-+]?\d+)?", text)
        if not m:
            return None
        try:
            return float(m.group(0))
        except Exception:
            return None

    def _call_llm(self, prompt: str) -> str:
        resp = self.model.generate_content(prompt)
        return (resp.text or "").strip()

    def score_pair(self, process: str, candidate: str, kind: str) -> float:
        """
        Score relationship between (process, candidate).
        kind ∈ {"actor", "store", "service"}.
        Returns float in [0,1].
        """
        # Fallback path (no LLM)
        if not self.enabled or self.model is None:
            return self.fallback.similarity(process, candidate)

        if kind not in {"actor", "store", "service"}:
            kind = "actor"

        if kind == "actor":
            desc = "how natural it is that this ACTOR initiates this PROCESS"
        elif kind == "store":
            desc = "how natural it is that this PROCESS reads/writes this DATA STORE"
        else:
            desc = "how natural it is that this PROCESS calls or depends on this SERVICE"

        prompt = f"""
You are scoring the relationship between a process and a {kind}.

Process: "{process}"
Candidate {kind}: "{candidate}"

Score {desc}.

Return a SINGLE number between 0 and 1 (0 = unrelated, 1 = very natural).
Output ONLY the number.
"""
        try:
            raw = self._call_llm(prompt)
            val = self._first_number(raw)
            if val is None:
                if self.debug:
                    print(f"[LLM] Could not parse score from '{raw}', falling back.")
                return self.fallback.similarity(process, candidate)
            val = max(0.0, min(1.0, float(val)))
            if self.debug:
                print(f"[LLM] score_pair('{process}', '{candidate}', {kind}) = {val:.4f} (raw='{raw}')")
            return val
        except Exception as e:
            if self.debug:
                print(f"[LLM] Error scoring ('{process}', '{candidate}', {kind}): {e}")
            return self.fallback.similarity(process, candidate)


# -----------------------------
# DFD Builder for canonical schema
# -----------------------------

@dataclass
class DFDConfig:
    max_sources_per_process: int = 2
    max_store_targets_per_process: int = 2
    max_service_targets_per_process: int = 2
    min_src_score: float = 0.20
    min_store_score: float = 0.20
    min_service_score: float = 0.20
    debug: bool = True


class DFDBuilder:
    """
    Input schema:

    {
      "entities": [
        { "name": "Customers", "type": "actor" },
        { "name": "Vendors",   "type": "actor" },
        { "name": "Stripe",    "type": "service", "category": "payment" },
        { "name": "Twilio",    "type": "service", "category": "notification" }
      ],
      "processes": [
        { "name": "Login",            "category": "auth" },
        { "name": "Search Products",  "category": "search" },
        { "name": "View Cart",        "category": "checkout" },
        { "name": "Checkout And Pay", "category": "payment" }
      ],
      "data_stores": [
        "Order Database",
        "Payment Database",
        "Product Database",
        "User Accounts Database"
      ]
    }
    """

    # Rough generic role access
    ROLE_ACCESS: Dict[str, set] = {
        "customer": {"auth", "search", "checkout", "payment", "order", "support", "notify"},
        "user":     {"auth", "search", "checkout", "payment", "order", "support", "notify"},
        "buyer":    {"auth", "search", "checkout", "payment", "order"},
        "vendor":   {"auth", "search", "order", "admin", "analytics"},
        "seller":   {"auth", "search", "order", "admin", "analytics"},
        "admin":    {"admin", "analytics", "support"},
        "manager":  {"admin", "analytics"},
        "support":  {"support", "order"},
        "agent":    {"support", "order"},
        "driver":   {"order", "support", "logistics"},
        "doctor":   {"auth", "consult", "order", "record", "analytics"},
        "patient":  {"auth", "search", "order"},
    }

    # Service compatibility: process.category -> allowed service categories
    SERVICE_COMPAT: Dict[str, set] = {
        "auth":     {"identity", "auth", "login"},
        "search":   {"search", "analytics"},
        "checkout": {"payment", "checkout", "cart", "logistics", "fulfillment"},
        "payment":  {"payment", "billing"},
        "order":    {"logistics", "delivery", "notification"},
        "notify":   {"notification", "messaging", "sms", "email"},
        "analytics":{"analytics", "logging", "monitoring"},
        # others -> no hard restriction (handled via fallback)
    }

    # Store compatibility via inferred tags
    STORE_COMPAT: Dict[str, set] = {
        "auth":     {"user"},
        "search":   {"catalog"},
        "checkout": {"order", "payment", "catalog"},
        "payment":  {"payment", "order"},
        "order":    {"order"},
        "analytics":{"events", "generic"},
        "notify":   {"generic"},
        # others -> generic
    }

    def __init__(self, spec: Dict[str, Any], config: Optional[DFDConfig] = None):
        self.raw = spec
        self.cfg = config or DFDConfig()
        self.semantic_fallback = SemanticMatcher(debug=self.cfg.debug)
        self.llm = LLMSemantic(self.semantic_fallback, model_name="gemini-2.5-flash", debug=self.cfg.debug)

        self.entities_raw: List[Dict[str, Any]] = []
        self.processes_raw: List[Dict[str, Any]] = []
        self.data_stores: List[str] = []

        self.actors: List[str] = []
        self.services: List[Dict[str, str]] = []  # {name, category}
        self.processes: List[Dict[str, str]] = [] # {name, category}
        self.store_tags: Dict[str, str] = {}      # name -> tag

        self.data_flows: List[str] = []

    # ---------- public API ----------

    def build(self) -> Dict[str, Any]:
        self._parse_input()
        self._infer_store_tags()
        self._build_flows()
        return {
            "entities": self.entities_raw,
            "processes": self.processes_raw,
            "data_stores": self.data_stores,
            "data_flows": self.data_flows,
        }

    # ---------- parsing ----------

    def _parse_input(self):
        ents = split_list_field(self.raw.get("entities"))
        procs = split_list_field(self.raw.get("processes"))
        stores = split_list_field(self.raw.get("data_stores"))

        # normalize entities
        norm_entities = []
        actors = []
        services = []

        for e in ents:
            if not isinstance(e, dict):
                continue
            name = smart_capitalize(str(e.get("name", "")).strip())
            if not name:
                continue
            etype = str(e.get("type", "actor")).strip().lower()
            cat = str(e.get("category", "")).strip().lower()
            obj = {"name": name, "type": etype}
            if cat:
                obj["category"] = cat
            norm_entities.append(obj)

            if etype == "actor":
                actors.append(name)
            elif etype == "service":
                services.append({"name": name, "category": cat})

        # normalize processes
        norm_processes = []
        for p in procs:
            if not isinstance(p, dict):
                continue
            name = smart_capitalize(str(p.get("name", "")).strip())
            if not name:
                continue
            cat = str(p.get("category", "misc")).strip().lower() or "misc"
            norm_processes.append({"name": name, "category": cat})

        # normalize stores
        norm_stores = []
        for s in stores:
            name = smart_capitalize(str(s).strip())
            if name:
                norm_stores.append(name)

        self.entities_raw = norm_entities
        self.processes_raw = norm_processes
        self.data_stores = norm_stores
        self.actors = actors
        self.services = services
        self.processes = norm_processes

        if self.cfg.debug:
            print("[DEBUG] Parsed entities:", norm_entities)
            print("[DEBUG] Parsed processes:", norm_processes)
            print("[DEBUG] Parsed data_stores:", norm_stores)

    # ---------- store tagging ----------

    @staticmethod
    def _infer_store_tag(name: str) -> str:
        t = name.lower()
        if "user" in t or "account" in t or "profile" in t:
            return "user"
        if "order" in t or "cart" in t or "booking" in t:
            return "order"
        if "pay" in t or "billing" in t or "invoice" in t:
            return "payment"
        if "product" in t or "catalog" in t or "inventory" in t or "stock" in t:
            return "catalog"
        if "event" in t or "stream" in t or "log" in t:
            return "events"
        return "generic"

    def _infer_store_tags(self):
        self.store_tags = {s: self._infer_store_tag(s) for s in self.data_stores}
        if self.cfg.debug:
            print("[DEBUG] Store tags:", self.store_tags)

    # ---------- role and compatibility ----------

    def _infer_role(self, actor_name: str) -> str:
        t = actor_name.lower()
        for role_kw in self.ROLE_ACCESS.keys():
            if role_kw in t:
                return role_kw
        return "user"

    def _service_allowed_for_category(self, svc_cat: str, proc_cat: str) -> bool:
        svc_cat = svc_cat.lower().strip()
        proc_cat = proc_cat.lower().strip()
        allowed = self.SERVICE_COMPAT.get(proc_cat)
        if not allowed:
            # If no specific restriction, keep it soft: let LLM scoring handle relevance
            return True
        return svc_cat in allowed

    def _store_allowed_for_category(self, store_name: str, proc_cat: str) -> bool:
        tag = self.store_tags.get(store_name, "generic")
        allowed = self.STORE_COMPAT.get(proc_cat)
        if not allowed:
            # no restriction for this category
            return True
        return tag in allowed

    # ---------- candidate selection ----------

    def _candidate_sources(self, proc_name: str, proc_cat: str) -> List[Tuple[str, float]]:
        out: List[Tuple[str, float]] = []

        for a in self.actors:
            role = self._infer_role(a)
            allowed_cats = self.ROLE_ACCESS.get(role, {"auth", "search", "checkout", "payment", "order"})
            if proc_cat not in allowed_cats and proc_cat != "misc":
                continue

            score = self.llm.score_pair(proc_name, a, "actor")
            if self.cfg.debug:
                print(f"[DEBUG] sim(actor: '{a}' → '{proc_name}') = {score:.4f}")
            if score >= self.cfg.min_src_score:
                out.append((a, score))

        if not out and self.actors:
            # pick best single actor
            scores = [(a, self.llm.score_pair(proc_name, a, "actor")) for a in self.actors]
            best_a, best_s = max(scores, key=lambda x: x[1])
            if self.cfg.debug:
                print(f"[DEBUG] fallback actor for '{proc_name}' -> '{best_a}' ({best_s:.4f})")
            out = [(best_a, best_s)]

        out.sort(key=lambda x: x[1], reverse=True)
        return out[: self.cfg.max_sources_per_process]

    def _candidate_stores(self, proc_name: str, proc_cat: str) -> List[Tuple[str, float]]:
        out: List[Tuple[str, float]] = []

        for s in self.data_stores:
            if not self._store_allowed_for_category(s, proc_cat):
                continue
            score = self.llm.score_pair(proc_name, s, "store")
            if self.cfg.debug:
                print(f"[DEBUG]   sim(store: '{s}' ↔ '{proc_name}') = {score:.4f}")
            if score >= self.cfg.min_store_score:
                out.append((s, score))

        out.sort(key=lambda x: x[1], reverse=True)
        return out[: self.cfg.max_store_targets_per_process]

    def _candidate_services(self, proc_name: str, proc_cat: str) -> List[Tuple[str, float]]:
        out: List[Tuple[str, float]] = []

        for svc in self.services:
            name = svc["name"]
            cat = svc.get("category", "").lower()

            if not self._service_allowed_for_category(cat, proc_cat):
                continue

            score = self.llm.score_pair(proc_name, name, "service")
            if self.cfg.debug:
                print(f"[DEBUG]   sim(service: '{name}' ↔ '{proc_name}') = {score:.4f}")
            if score >= self.cfg.min_service_score:
                out.append((name, score))

        out.sort(key=lambda x: x[1], reverse=True)
        return out[: self.cfg.max_service_targets_per_process]

    # ---------- flow construction ----------

    def _build_flows(self):
        flows: List[str] = []
        counter = 1

        for proc in self.processes:
            proc_name = proc["name"]
            proc_cat = proc.get("category", "misc").lower()

            if self.cfg.debug:
                print("\n" + "=" * 70)
                print(f"[DEBUG] PROCESS: {proc_name}")
                print("=" * 70)

            srcs = self._candidate_sources(proc_name, proc_cat)
            store_targets = self._candidate_stores(proc_name, proc_cat)
            svc_targets = self._candidate_services(proc_name, proc_cat)

            targets: List[Tuple[str, float, str]] = []
            for s, sc in store_targets:
                targets.append((s, sc, "store"))
            for s, sc in svc_targets:
                targets.append((s, sc, "service"))

            # If we somehow got zero targets, but have stores, pick the top store
            if not targets and self.data_stores:
                s = self.data_stores[0]
                score = self.llm.score_pair(proc_name, s, "store")
                targets.append((s, score, "store"))

            for actor_name, src_score in srcs:
                for tgt_name, tgt_score, tgt_kind in targets:
                    if actor_name == tgt_name:
                        continue
                    # final safety: always Actor → Process → Target
                    flows.append(f"{counter}. {actor_name} → {proc_name} → {tgt_name}")
                    counter += 1

        self.data_flows = flows


# -----------------------------
# Draw.io XML generator
# -----------------------------

class DrawioGenerator:
    def __init__(self, dfd: Dict[str, Any]):
        self.dfd = dfd
        self.col_x = {
            "actor": 80,
            "process": 420,
            "store": 820,
            "service": 1180,
        }
        self.y_start = 80
        self.y_spacing = 120

    def _create_cell(self, parent, attrs: Dict[str, str]):
        return ET.SubElement(parent, "mxCell", attrs)

    def render(self, filename: str = "dfd_output.drawio") -> str:
        entities = self.dfd.get("entities", [])
        processes = self.dfd.get("processes", [])
        data_stores = self.dfd.get("data_stores", [])
        flows = self.dfd.get("data_flows", [])

        actors = [e["name"] for e in entities if e.get("type") == "actor"]
        services = [e for e in entities if e.get("type") == "service"]

        # Build XML skeleton
        mxfile = ET.Element("mxfile", attrib={"host": "app.diagrams.net"})
        diagram = ET.SubElement(mxfile, "diagram", attrib={"id": "dfd-1", "name": "DFD"})
        model = ET.SubElement(
            diagram,
            "mxGraphModel",
            attrib={
                "dx": "2000",
                "dy": "1400",
                "grid": "1",
                "gridSize": "10",
                "page": "1",
                "pageScale": "1",
                "pageWidth": "2200",
                "pageHeight": "1600",
            },
        )
        root = ET.SubElement(model, "root")
        ET.SubElement(root, "mxCell", attrib={"id": "0"})
        ET.SubElement(root, "mxCell", attrib={"id": "1", "parent": "0"})

        cell_id = 2
        id_map: Dict[str, str] = {}

        # Actors (left)
        y = self.y_start
        for name in actors:
            node_id = str(cell_id); cell_id += 1
            id_map[name] = node_id
            cell = self._create_cell(
                root,
                {
                    "id": node_id,
                    "value": name,
                    "style": "rounded=1;whiteSpace=wrap;html=1;fillColor=#2b3b4c;strokeColor=#4f6576;"
                             "fontColor=#ffffff;fontSize=12;",
                    "vertex": "1",
                    "parent": "1",
                },
            )
            geom = ET.SubElement(
                cell,
                "mxGeometry",
                attrib={
                    "x": str(self.col_x["actor"]),
                    "y": str(y),
                    "width": "160",
                    "height": "60",
                },
            )
            geom.set("as", "geometry")
            y += self.y_spacing

        # Processes (middle)
        y = self.y_start
        for p in processes:
            name = p["name"]
            node_id = str(cell_id); cell_id += 1
            id_map[name] = node_id
            cell = self._create_cell(
                root,
                {
                    "id": node_id,
                    "value": name,
                    "style": "ellipse;whiteSpace=wrap;html=1;fillColor=#2e5f3c;strokeColor=#2e5f3c;"
                             "fontColor=#ffffff;fontSize=12;",
                    "vertex": "1",
                    "parent": "1",
                },
            )
            geom = ET.SubElement(
                cell,
                "mxGeometry",
                attrib={
                    "x": str(self.col_x["process"]),
                    "y": str(y),
                    "width": "200",
                    "height": "80",
                },
            )
            geom.set("as", "geometry")
            y += self.y_spacing

        # Data stores (right-mid)
        y = self.y_start
        for s in data_stores:
            node_id = str(cell_id); cell_id += 1
            id_map[s] = node_id
            cell = self._create_cell(
                root,
                {
                    "id": node_id,
                    "value": s,
                    "style": "shape=partialRectangle;whiteSpace=wrap;html=1;fillColor=#5b3a06;"
                             "strokeColor=#d6a24f;fontColor=#ffffff;fontSize=12;",
                    "vertex": "1",
                    "parent": "1",
                },
            )
            geom = ET.SubElement(
                cell,
                "mxGeometry",
                attrib={
                    "x": str(self.col_x["store"]),
                    "y": str(y),
                    "width": "200",
                    "height": "60",
                },
            )
            geom.set("as", "geometry")
            y += self.y_spacing

        # Services (far right)
        y = self.y_start
        for svc in services:
            name = svc["name"]
            node_id = str(cell_id); cell_id += 1
            id_map[name] = node_id
            cell = self._create_cell(
                root,
                {
                    "id": node_id,
                    "value": name,
                    "style": "rounded=1;whiteSpace=wrap;html=1;fillColor=#8a611a;strokeColor=#4f3b12;"
                             "fontColor=#ffffff;fontSize=12;",
                    "vertex": "1",
                    "parent": "1",
                },
            )
            geom = ET.SubElement(
                cell,
                "mxGeometry",
                attrib={
                    "x": str(self.col_x["service"]),
                    "y": str(y),
                    "width": "200",
                    "height": "60",
                },
            )
            geom.set("as", "geometry")
            y += self.y_spacing

        # Edges (flows of form "N. Source → Process → Target")
        edge_id = cell_id
        for flow in flows:
            try:
                num_part, path = flow.split(". ", 1)
            except ValueError:
                continue
            parts = [c.strip() for c in path.split("→")]
            if len(parts) != 3:
                continue
            src, proc, tgt = parts
            src_id = id_map.get(src)
            proc_id = id_map.get(proc)
            tgt_id = id_map.get(tgt)
            if not (src_id and proc_id and tgt_id):
                continue

            # Source -> Process
            e1_id = str(edge_id); edge_id += 1
            cell1 = self._create_cell(
                root,
                {
                    "id": e1_id,
                    "value": num_part,
                    "style": "edgeStyle=orthogonalEdgeStyle;rounded=0;endArrow=classic;"
                             "strokeWidth=2;html=1;",
                    "edge": "1",
                    "parent": "1",
                    "source": src_id,
                    "target": proc_id,
                },
            )
            geom1 = ET.SubElement(cell1, "mxGeometry", attrib={"relative": "1"})
            geom1.set("as", "geometry")

            # Process -> Target
            e2_id = str(edge_id); edge_id += 1
            cell2 = self._create_cell(
                root,
                {
                    "id": e2_id,
                    "value": "",
                    "style": "edgeStyle=orthogonalEdgeStyle;rounded=0;endArrow=classic;"
                             "strokeWidth=2;html=1;",
                    "edge": "1",
                    "parent": "1",
                    "source": proc_id,
                    "target": tgt_id,
                },
            )
            geom2 = ET.SubElement(cell2, "mxGeometry", attrib={"relative": "1"})
            geom2.set("as", "geometry")

        xml = ET.tostring(mxfile, encoding="unicode")
        xml = '<?xml version="1.0" encoding="UTF-8"?>\n' + xml
        with open(filename, "w", encoding="utf-8") as f:
            f.write(xml)
        return filename


# -----------------------------
# CLI / test harness
# -----------------------------

def main():
    # Example 1: Grocery / e-commerce
    grocery = {
        "entities": [
            {"name": "Customers", "type": "actor"},
            {"name": "Vendors",   "type": "actor"},
            {"name": "Stripe",    "type": "service", "category": "payment"},
            {"name": "Twilio",    "type": "service", "category": "notification"},
        ],
        "processes": [
            {"name": "Login",            "category": "auth"},
            {"name": "Search Products",  "category": "search"},
            {"name": "View Cart",        "category": "checkout"},
            {"name": "Checkout And Pay", "category": "payment"},
        ],
        "data_stores": [
            "Order Database",
            "Payment Database",
            "Product Database",
            "User Accounts Database",
        ],
    }

    # Example 2: Healthcare snippet (smaller, not full MediLink monster)
    healthcare = {
        "entities": [
            {"name": "Patients", "type": "actor"},
            {"name": "Doctors",  "type": "actor"},
            {"name": "Stripe Connect", "type": "service", "category": "payment"},
            {"name": "Twilio Video",   "type": "service", "category": "communication"},
            {"name": "Auth0",          "type": "service", "category": "identity"},
        ],
        "processes": [
            {"name": "Biometric Login",           "category": "auth"},
            {"name": "AI Symptom Triage",         "category": "analytics"},
            {"name": "Video Consultation",        "category": "consult"},
            {"name": "Prescription Management",   "category": "order"},
            {"name": "Payment Collection",        "category": "payment"},
        ],
        "data_stores": [
            "Patient Records Database",
            "Consultation Log Store",
            "Prescription Orders DB",
            "Payment Ledger",
        ],
    }

    print("Paste JSON (matching canonical schema) or press Enter to use grocery example:")
    raw = input().strip()
    if raw:
        try:
            spec = json.loads(raw)
        except Exception as e:
            print("Invalid JSON, using grocery example. Error:", e)
            spec = grocery
    else:
        spec = grocery

    cfg = DFDConfig(debug=True)
    builder = DFDBuilder(spec, config=cfg)
    dfd = builder.build()

    print("\n========== DFD JSON OUTPUT ==========\n")
    print(json.dumps(dfd, indent=2, ensure_ascii=False))

    gen = DrawioGenerator(dfd)
    out_file = gen.render("dfd_output.drawio")
    print(f"\n✔ Saved: {out_file} — import it in diagrams.net (File → Import → File)")


if __name__ == "__main__":
    main()
