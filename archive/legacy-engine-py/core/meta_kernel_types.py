from __future__ import annotations

import re
import sys
from datetime import (
    date,
    datetime,
    time
)
from decimal import Decimal
from enum import Enum
from typing import (
    Any,
    ClassVar,
    Literal,
    Optional,
    Union
)

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    RootModel,
    SerializationInfo,
    SerializerFunctionWrapHandler,
    field_validator,
    model_serializer
)


metamodel_version = "1.12.0"
version = "None"


class ConfiguredBaseModel(BaseModel):
    model_config = ConfigDict(
        serialize_by_alias = True,
        validate_by_name = True,
        validate_assignment = True,
        validate_default = True,
        extra = "forbid",
        arbitrary_types_allowed = True,
        use_enum_values = True,
        strict = False,
    )





class LinkMLMeta(RootModel):
    root: dict[str, Any] = {}
    model_config = ConfigDict(frozen=True)

    def __getattr__(self, key:str):
        return getattr(self.root, key)

    def __getitem__(self, key:str):
        return self.root[key]

    def __setitem__(self, key:str, value):
        self.root[key] = value

    def __contains__(self, key:str) -> bool:
        return key in self.root


linkml_meta = LinkMLMeta({'default_prefix': 'pmk',
     'default_range': 'string',
     'description': 'Domain-agnostic LinkML meta-kernel uniting gUFO/BFO '
                    'ontological primitives (Holons, Relators, Stocks, Flows), '
                    'Knowledge Atoms (D/P/C/N) with Rulings (R-/T-), Work '
                    'Breakdown Structure & Critical Path (WorkItem), Typed Impact '
                    'Edges, Staleness Tracking, and PROV-O Provenance.',
     'id': 'https://w3id.org/polymath/meta-kernel',
     'imports': ['linkml:types'],
     'name': 'meta_kernel',
     'prefixes': {'linkml': {'prefix_prefix': 'linkml',
                             'prefix_reference': 'https://w3id.org/linkml/'},
                  'pmk': {'prefix_prefix': 'pmk',
                          'prefix_reference': 'https://w3id.org/polymath/meta-kernel#'},
                  'prov': {'prefix_prefix': 'prov',
                           'prefix_reference': 'http://www.w3.org/ns/prov#'},
                  'skos': {'prefix_prefix': 'skos',
                           'prefix_reference': 'http://www.w3.org/2004/02/skos/core#'}},
     'source_file': 'C:\\projects\\placid\\ontology\\meta-kernel.linkml.yaml',
     'title': 'Placid Meta-Atlas Domain-Agnostic Kernel'} )

class AtomKind(str, Enum):
    D = "D"
    """
    Definition atom (classes, kinds, primitives)
    """
    P = "P"
    """
    Proposition atom (rules, invariants, dynamics laws)
    """
    C = "C"
    """
    Corollary atom (entailed from D and P atoms)
    """
    N = "N"
    """
    Note atom (explanatory annotation, not reasoned over)
    """


class RulingStatus(str, Enum):
    R = "R"
    """
    Canonical ruling (binding)
    """
    T = "T"
    """
    Tentative ruling (defeasible default)
    """


class ImpactEdgeType(str, Enum):
    DEFINES = "DEFINES"
    """
    Conceptual definition dependency
    """
    CONSTRAINS = "CONSTRAINS"
    """
    Rule, SHACL, CUE, or Alloy constraint governing target
    """
    DERIVES = "DERIVES"
    """
    Logical derivation (D/P -> C atom)
    """
    DEPENDS_ON = "DEPENDS_ON"
    """
    WBS / Critical Path predecessor dependency
    """
    PART_OF = "PART_OF"
    """
    Structural / holonic containment
    """
    COARSE_GRAINS_TO = "COARSE_GRAINS_TO"
    """
    Micro-rung state maps onto macro-rung unit
    """
    GOVERNS = "GOVERNS"
    """
    Policy or ruling governs operational node or rule
    """
    SIMULATES = "SIMULATES"
    """
    Layer 8 stock-flow or statechart simulates node/system
    """
    VERIFIED_BY = "VERIFIED_BY"
    """
    Verification receipt or test evidence attached to target
    """


class PropagationPolicy(str, Enum):
    invalidate = "invalidate"
    """
    Mark target stale and require re-verification
    """
    recompute = "recompute"
    """
    Immediately recompute target (e.g. CPM schedule, rollup)
    """
    warn = "warn"
    """
    Emit impact warning without blocking
    """


class StalenessState(str, Enum):
    clean = "clean"
    stale = "stale"
    revalidating = "revalidating"
    failed = "failed"


class ImpactSeverity(str, Enum):
    breaking = "breaking"
    stale = "stale"
    warning = "warning"


class WorkStatus(str, Enum):
    pending = "pending"
    running = "running"
    blocked = "blocked"
    completed = "completed"
    failed = "failed"



class AtlasDocument(ConfiguredBaseModel):
    linkml_meta: ClassVar[LinkMLMeta] = LinkMLMeta({'from_schema': 'https://w3id.org/polymath/meta-kernel', 'tree_root': True})

    schema_version: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['AtlasDocument']} })
    generated_at: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['AtlasDocument']} })
    pack_id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['AtlasDocument']} })
    holons: Optional[list[Holon]] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['AtlasDocument']} })
    relators: Optional[list[Relator]] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['AtlasDocument']} })
    stocks: Optional[list[Stock]] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['AtlasDocument']} })
    flows: Optional[list[Flow]] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['AtlasDocument']} })
    atoms: Optional[list[KnowledgeAtom]] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['AtlasDocument']} })
    rulings: Optional[list[Ruling]] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['AtlasDocument']} })
    work_items: Optional[list[WorkItem]] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['AtlasDocument']} })
    impact_edges: Optional[list[ImpactEdge]] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['AtlasDocument']} })


class Holon(ConfiguredBaseModel):
    linkml_meta: ClassVar[LinkMLMeta] = LinkMLMeta({'from_schema': 'https://w3id.org/polymath/meta-kernel'})

    id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['Holon',
                       'Relator',
                       'Stock',
                       'Flow',
                       'KnowledgeAtom',
                       'Ruling',
                       'WorkItem',
                       'ImpactEdge',
                       'ProvenanceRecord']} })
    label: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['Holon', 'Relator', 'Stock', 'Flow']} })
    rung_id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['Holon']} })
    parent_id: Optional[str] = Field(default=None, description="""Optional enclosing parent holon ID""", json_schema_extra = { "linkml_meta": {'domain_of': ['Holon', 'WorkItem']} })
    description: Optional[str] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['Holon']} })
    skos_match: Optional[str] = Field(default=None, description="""Optional SKOS alignment URI""", json_schema_extra = { "linkml_meta": {'domain_of': ['Holon']} })


class Relator(ConfiguredBaseModel):
    linkml_meta: ClassVar[LinkMLMeta] = LinkMLMeta({'from_schema': 'https://w3id.org/polymath/meta-kernel'})

    id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['Holon',
                       'Relator',
                       'Stock',
                       'Flow',
                       'KnowledgeAtom',
                       'Ruling',
                       'WorkItem',
                       'ImpactEdge',
                       'ProvenanceRecord']} })
    label: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['Holon', 'Relator', 'Stock', 'Flow']} })
    relator_kind: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['Relator']} })
    participant_ids: list[str] = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['Relator']} })
    polarity: Optional[str] = Field(default=None, description="""Optional directional or informational polarity""", json_schema_extra = { "linkml_meta": {'domain_of': ['Relator']} })
    state: Optional[str] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['Relator']} })


class Stock(ConfiguredBaseModel):
    linkml_meta: ClassVar[LinkMLMeta] = LinkMLMeta({'from_schema': 'https://w3id.org/polymath/meta-kernel'})

    id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['Holon',
                       'Relator',
                       'Stock',
                       'Flow',
                       'KnowledgeAtom',
                       'Ruling',
                       'WorkItem',
                       'ImpactEdge',
                       'ProvenanceRecord']} })
    label: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['Holon', 'Relator', 'Stock', 'Flow']} })
    bearer_id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['Stock']} })
    unit: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['Stock']} })
    initial_value: Optional[float] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['Stock']} })


class Flow(ConfiguredBaseModel):
    linkml_meta: ClassVar[LinkMLMeta] = LinkMLMeta({'from_schema': 'https://w3id.org/polymath/meta-kernel'})

    id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['Holon',
                       'Relator',
                       'Stock',
                       'Flow',
                       'KnowledgeAtom',
                       'Ruling',
                       'WorkItem',
                       'ImpactEdge',
                       'ProvenanceRecord']} })
    label: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['Holon', 'Relator', 'Stock', 'Flow']} })
    from_stock_id: Optional[str] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['Flow']} })
    to_stock_id: Optional[str] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['Flow']} })
    rate_formula: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['Flow']} })


class KnowledgeAtom(ConfiguredBaseModel):
    linkml_meta: ClassVar[LinkMLMeta] = LinkMLMeta({'from_schema': 'https://w3id.org/polymath/meta-kernel'})

    id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['Holon',
                       'Relator',
                       'Stock',
                       'Flow',
                       'KnowledgeAtom',
                       'Ruling',
                       'WorkItem',
                       'ImpactEdge',
                       'ProvenanceRecord']} })
    atom_kind: AtomKind = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['KnowledgeAtom']} })
    statement: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['KnowledgeAtom']} })
    formal_expr: Optional[str] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['KnowledgeAtom']} })
    derived_from: Optional[list[str]] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['KnowledgeAtom']} })
    ruling_status: RulingStatus = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['KnowledgeAtom']} })


class Ruling(ConfiguredBaseModel):
    linkml_meta: ClassVar[LinkMLMeta] = LinkMLMeta({'from_schema': 'https://w3id.org/polymath/meta-kernel'})

    id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['Holon',
                       'Relator',
                       'Stock',
                       'Flow',
                       'KnowledgeAtom',
                       'Ruling',
                       'WorkItem',
                       'ImpactEdge',
                       'ProvenanceRecord']} })
    title: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['Ruling', 'WorkItem']} })
    status: RulingStatus = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['Ruling', 'WorkItem', 'StalenessRecord']} })
    proposer: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['Ruling']} })
    issued_at: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['Ruling']} })
    defeats_ruling_id: Optional[str] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['Ruling']} })


class WorkItem(ConfiguredBaseModel):
    linkml_meta: ClassVar[LinkMLMeta] = LinkMLMeta({'from_schema': 'https://w3id.org/polymath/meta-kernel'})

    id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['Holon',
                       'Relator',
                       'Stock',
                       'Flow',
                       'KnowledgeAtom',
                       'Ruling',
                       'WorkItem',
                       'ImpactEdge',
                       'ProvenanceRecord']} })
    title: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['Ruling', 'WorkItem']} })
    parent_id: Optional[str] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['Holon', 'WorkItem']} })
    status: WorkStatus = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['Ruling', 'WorkItem', 'StalenessRecord']} })
    assigned_role: Optional[str] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['WorkItem']} })
    duration_ms: Optional[int] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['WorkItem']} })
    early_start_ms: Optional[int] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['WorkItem']} })
    early_finish_ms: Optional[int] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['WorkItem']} })
    late_start_ms: Optional[int] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['WorkItem']} })
    late_finish_ms: Optional[int] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['WorkItem']} })
    total_float_ms: Optional[int] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['WorkItem']} })
    is_critical: Optional[bool] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['WorkItem']} })
    dependencies: Optional[list[str]] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['WorkItem']} })


class ImpactEdge(ConfiguredBaseModel):
    linkml_meta: ClassVar[LinkMLMeta] = LinkMLMeta({'from_schema': 'https://w3id.org/polymath/meta-kernel'})

    id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['Holon',
                       'Relator',
                       'Stock',
                       'Flow',
                       'KnowledgeAtom',
                       'Ruling',
                       'WorkItem',
                       'ImpactEdge',
                       'ProvenanceRecord']} })
    source_id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['ImpactEdge']} })
    target_id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['ImpactEdge', 'StalenessRecord']} })
    edge_type: ImpactEdgeType = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['ImpactEdge']} })
    propagation_policy: PropagationPolicy = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['ImpactEdge']} })
    weight: Optional[float] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['ImpactEdge']} })
    rationale: Optional[str] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['ImpactEdge']} })


class StalenessRecord(ConfiguredBaseModel):
    linkml_meta: ClassVar[LinkMLMeta] = LinkMLMeta({'from_schema': 'https://w3id.org/polymath/meta-kernel'})

    target_id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['ImpactEdge', 'StalenessRecord']} })
    cause_change_id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['StalenessRecord']} })
    cause_node_id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['StalenessRecord']} })
    severity: ImpactSeverity = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['StalenessRecord']} })
    status: StalenessState = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['Ruling', 'WorkItem', 'StalenessRecord']} })
    reason: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['StalenessRecord']} })
    updated_at_utc: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['StalenessRecord']} })


class ProvenanceRecord(ConfiguredBaseModel):
    linkml_meta: ClassVar[LinkMLMeta] = LinkMLMeta({'from_schema': 'https://w3id.org/polymath/meta-kernel'})

    id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['Holon',
                       'Relator',
                       'Stock',
                       'Flow',
                       'KnowledgeAtom',
                       'Ruling',
                       'WorkItem',
                       'ImpactEdge',
                       'ProvenanceRecord']} })
    actor: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['ProvenanceRecord']} })
    source_uri: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['ProvenanceRecord']} })
    digest_sha256: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['ProvenanceRecord']} })
    timestamp_utc: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['ProvenanceRecord']} })


# Model rebuild
# see https://pydantic-docs.helpmanual.io/usage/models/#rebuilding-a-model
AtlasDocument.model_rebuild()
Holon.model_rebuild()
Relator.model_rebuild()
Stock.model_rebuild()
Flow.model_rebuild()
KnowledgeAtom.model_rebuild()
Ruling.model_rebuild()
WorkItem.model_rebuild()
ImpactEdge.model_rebuild()
StalenessRecord.model_rebuild()
ProvenanceRecord.model_rebuild()
