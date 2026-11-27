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


linkml_meta = LinkMLMeta({'default_prefix': 'sdlc',
     'default_range': 'string',
     'description': 'Formal SDLC ontology modeling endurant software artifacts, '
                    'lifecycle phases, anti-rigid authority roles (gUFO Role vs '
                    'WorkerKind), capability slots, assignment bindings, '
                    'verification claims, handoff airlocks, and bounded rework '
                    "routes anchored to Placid's L3 CodeGraph nodes.",
     'id': 'https://w3id.org/polymath/sdlc-kernel',
     'imports': ['linkml:types'],
     'name': 'sdlc_kernel',
     'prefixes': {'cgo': {'prefix_prefix': 'cgo',
                          'prefix_reference': 'https://w3id.org/polymath/code-graph-ontology#'},
                  'linkml': {'prefix_prefix': 'linkml',
                             'prefix_reference': 'https://w3id.org/linkml/'},
                  'pmk': {'prefix_prefix': 'pmk',
                          'prefix_reference': 'https://w3id.org/polymath/meta-kernel#'},
                  'sdlc': {'prefix_prefix': 'sdlc',
                           'prefix_reference': 'https://w3id.org/polymath/sdlc-kernel#'}},
     'source_file': 'C:\\projects\\placid\\ontology\\sdlc-kernel.linkml.yaml',
     'title': 'Placid SDLC Domain Ontology'} )

class SdlcArtifactKind(str, Enum):
    intent_charter = "intent_charter"
    """
    Business problem, KPIs, budget ceiling, and negative scope
    """
    specification_rule = "specification_rule"
    """
    Verifiable EARS requirements, JDM decision tables, and compliance obligations
    """
    architecture_contract = "architecture_contract"
    """
    Bounded contexts, API/LinkML/DB schemas, statecharts, and ADRs
    """
    implementation_code = "implementation_code"
    """
    Executable source files, UI components, migrations, and IaC
    """
    verification_evidence = "verification_evidence"
    """
    Independent test results, SAST/SCA scans, SHACL/CUE/Alloy proofs, and provenance
    """
    runtime_release = "runtime_release"
    """
    Deployed build, SBOM attestation, and progressive rollout state
    """
    operational_signal = "operational_signal"
    """
    Production SLO alerts, OTel traces, incidents, and customer bug reproductions
    """


class SdlcPhase(str, Enum):
    proposed = "proposed"
    scoped = "scoped"
    specified = "specified"
    contracted = "contracted"
    implemented = "implemented"
    verified = "verified"
    released = "released"
    observed = "observed"
    degraded = "degraded"
    superseded = "superseded"


class SdlcValidity(str, Enum):
    clean = "clean"
    stale = "stale"
    revalidating = "revalidating"
    failed = "failed"


class AuthorityClass(str, Enum):
    scoper = "scoper"
    """
    Defines problem intent, KPIs, budget, and negative scope
    """
    specifier = "specifier"
    """
    Translates intent and policy into deterministic rules and EARS specs
    """
    contractor = "contractor"
    """
    Owns system boundaries, schemas, statecharts, and structural invariants
    """
    implementer = "implementer"
    """
    Mutates implementation artifacts within a scoped MutationLease
    """
    independent_verifier = "independent_verifier"
    """
    Executes clean-snapshot verification; forbidden from certifying own edits
    """
    risk_approver = "risk_approver"
    """
    Human authority granting waivers, release approvals, or HITL decisions
    """
    operator = "operator"
    """
    Operates deployments, SLOs, incident mitigation, and field feedback intake
    """


class WorkerKind(str, Enum):
    human = "human"
    agent = "agent"
    deterministic_script = "deterministic_script"


class DefectClass(str, Enum):
    SCOPE_EXCEEDED = "SCOPE_EXCEEDED"
    RULE_AMBIGUITY = "RULE_AMBIGUITY"
    CONTRACT_FLAW = "CONTRACT_FLAW"
    CODE_DEFECT = "CODE_DEFECT"
    SECURITY_BLOCK = "SECURITY_BLOCK"
    A11Y_REGRESSION = "A11Y_REGRESSION"
    PERF_REGRESSION = "PERF_REGRESSION"



class SdlcDomainDocument(ConfiguredBaseModel):
    linkml_meta: ClassVar[LinkMLMeta] = LinkMLMeta({'from_schema': 'https://w3id.org/polymath/sdlc-kernel', 'tree_root': True})

    schema_version: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['SdlcDomainDocument']} })
    generated_at: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['SdlcDomainDocument']} })
    artifacts: Optional[list[SdlcArtifact]] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['SdlcDomainDocument']} })
    role_profiles: Optional[list[RoleAuthorityProfile]] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['SdlcDomainDocument']} })
    assignments: Optional[list[AssignmentBinding]] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['SdlcDomainDocument']} })
    verification_claims: Optional[list[VerificationClaim]] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['SdlcDomainDocument']} })
    handoff_gates: Optional[list[HandoffGate]] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['SdlcDomainDocument']} })
    rework_routes: Optional[list[ReworkRoute]] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['SdlcDomainDocument']} })


class SdlcArtifact(ConfiguredBaseModel):
    linkml_meta: ClassVar[LinkMLMeta] = LinkMLMeta({'from_schema': 'https://w3id.org/polymath/sdlc-kernel'})

    id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['SdlcArtifact',
                       'AssignmentBinding',
                       'VerificationClaim',
                       'HandoffGate',
                       'ReworkRoute']} })
    title: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['SdlcArtifact']} })
    kind: SdlcArtifactKind = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['SdlcArtifact']} })
    phase: SdlcPhase = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['SdlcArtifact']} })
    validity: SdlcValidity = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['SdlcArtifact']} })
    owner_role: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['SdlcArtifact']} })
    code_node_refs: Optional[list[str]] = Field(default=None, description="""Optional L3 GraphNode IDs realized or governed by this artifact""", json_schema_extra = { "linkml_meta": {'domain_of': ['SdlcArtifact']} })
    depends_on_artifact_ids: Optional[list[str]] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['SdlcArtifact']} })


class RoleAuthorityProfile(ConfiguredBaseModel):
    linkml_meta: ClassVar[LinkMLMeta] = LinkMLMeta({'from_schema': 'https://w3id.org/polymath/sdlc-kernel'})

    role_id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['RoleAuthorityProfile', 'AssignmentBinding']} })
    role_title: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['RoleAuthorityProfile']} })
    cluster_id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['RoleAuthorityProfile']} })
    authority_class: AuthorityClass = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['RoleAuthorityProfile']} })
    owned_artifact_kinds: list[SdlcArtifactKind] = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['RoleAuthorityProfile']} })
    readable_artifact_kinds: Optional[list[SdlcArtifactKind]] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['RoleAuthorityProfile']} })
    forbidden_mutations: Optional[list[str]] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['RoleAuthorityProfile']} })
    core_capability_slots: list[str] = Field(default=..., description="""Primary always-mounted capabilities (strictly <= 5)""", json_schema_extra = { "linkml_meta": {'domain_of': ['RoleAuthorityProfile']} })
    ondemand_capability_slots: Optional[list[str]] = Field(default=None, description="""Lazy/CLI capabilities invoked on demand""", json_schema_extra = { "linkml_meta": {'domain_of': ['RoleAuthorityProfile']} })
    exit_gate_checks: list[str] = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['RoleAuthorityProfile']} })
    implemented_in_placid: bool = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['RoleAuthorityProfile']} })


class AssignmentBinding(ConfiguredBaseModel):
    linkml_meta: ClassVar[LinkMLMeta] = LinkMLMeta({'from_schema': 'https://w3id.org/polymath/sdlc-kernel'})

    id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['SdlcArtifact',
                       'AssignmentBinding',
                       'VerificationClaim',
                       'HandoffGate',
                       'ReworkRoute']} })
    work_item_id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['AssignmentBinding']} })
    role_id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['RoleAuthorityProfile', 'AssignmentBinding']} })
    worker_kind: WorkerKind = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['AssignmentBinding']} })
    worker_id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['AssignmentBinding']} })
    mutation_scope_paths: Optional[list[str]] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['AssignmentBinding']} })
    snapshot_sha: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['AssignmentBinding', 'VerificationClaim']} })


class VerificationClaim(ConfiguredBaseModel):
    linkml_meta: ClassVar[LinkMLMeta] = LinkMLMeta({'from_schema': 'https://w3id.org/polymath/sdlc-kernel'})

    id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['SdlcArtifact',
                       'AssignmentBinding',
                       'VerificationClaim',
                       'HandoffGate',
                       'ReworkRoute']} })
    subject_artifact_id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['VerificationClaim']} })
    snapshot_sha: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['AssignmentBinding', 'VerificationClaim']} })
    policy_hash: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['VerificationClaim']} })
    author_role: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['VerificationClaim']} })
    verifier_role: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['VerificationClaim']} })
    tests_executed: int = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['VerificationClaim']} })
    passed: bool = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['VerificationClaim']} })


class HandoffGate(ConfiguredBaseModel):
    linkml_meta: ClassVar[LinkMLMeta] = LinkMLMeta({'from_schema': 'https://w3id.org/polymath/sdlc-kernel'})

    id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['SdlcArtifact',
                       'AssignmentBinding',
                       'VerificationClaim',
                       'HandoffGate',
                       'ReworkRoute']} })
    from_role: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['HandoffGate', 'ReworkRoute']} })
    to_role: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['HandoffGate', 'ReworkRoute']} })
    required_artifact_kinds: list[SdlcArtifactKind] = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['HandoffGate']} })
    deterministic_checks: list[str] = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['HandoffGate']} })


class ReworkRoute(ConfiguredBaseModel):
    linkml_meta: ClassVar[LinkMLMeta] = LinkMLMeta({'from_schema': 'https://w3id.org/polymath/sdlc-kernel'})

    id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['SdlcArtifact',
                       'AssignmentBinding',
                       'VerificationClaim',
                       'HandoffGate',
                       'ReworkRoute']} })
    from_role: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['HandoffGate', 'ReworkRoute']} })
    to_role: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['HandoffGate', 'ReworkRoute']} })
    defect_class: DefectClass = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['ReworkRoute']} })
    max_rework_hops: int = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['ReworkRoute']} })
    escalation_role: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['ReworkRoute']} })


# Model rebuild
# see https://pydantic-docs.helpmanual.io/usage/models/#rebuilding-a-model
SdlcDomainDocument.model_rebuild()
SdlcArtifact.model_rebuild()
RoleAuthorityProfile.model_rebuild()
AssignmentBinding.model_rebuild()
VerificationClaim.model_rebuild()
HandoffGate.model_rebuild()
ReworkRoute.model_rebuild()
