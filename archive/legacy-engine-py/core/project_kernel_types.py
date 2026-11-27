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


linkml_meta = LinkMLMeta({'default_prefix': 'prj',
     'default_range': 'string',
     'description': 'Domain-independent Project Management ontology (PMBOK / '
                    'PRINCE2 / EVM / PERT / RAID) modeling bounded undertakings, '
                    'stakeholders, RACI, work package estimates, baselines, change '
                    'requests, stage gates, and risk/assumption/issue/dependency '
                    'registers.',
     'id': 'https://w3id.org/polymath/project-kernel',
     'imports': ['linkml:types'],
     'name': 'project_kernel',
     'prefixes': {'linkml': {'prefix_prefix': 'linkml',
                             'prefix_reference': 'https://w3id.org/linkml/'},
                  'pmk': {'prefix_prefix': 'pmk',
                          'prefix_reference': 'https://w3id.org/polymath/meta-kernel#'},
                  'prj': {'prefix_prefix': 'prj',
                          'prefix_reference': 'https://w3id.org/polymath/project-kernel#'}},
     'source_file': 'C:\\projects\\placid\\ontology\\project-kernel.linkml.yaml',
     'title': 'Placid Project Management Ontology'} )

class RaidCategory(str, Enum):
    risk = "risk"
    assumption = "assumption"
    issue = "issue"
    dependency = "dependency"


class ChangeRequestStatus(str, Enum):
    proposed = "proposed"
    under_review = "under_review"
    approved = "approved"
    rejected = "rejected"


class RaciRole(str, Enum):
    R = "R"
    A = "A"
    C = "C"
    I = "I"



class ProjectDomainDocument(ConfiguredBaseModel):
    linkml_meta: ClassVar[LinkMLMeta] = LinkMLMeta({'from_schema': 'https://w3id.org/polymath/project-kernel', 'tree_root': True})

    schema_version: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['ProjectDomainDocument']} })
    generated_at: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['ProjectDomainDocument']} })
    envelope: Optional[str] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['ProjectDomainDocument']} })
    work_packages: Optional[list[WorkPackageMetrics]] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['ProjectDomainDocument']} })
    baselines: Optional[list[ProjectBaseline]] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['ProjectDomainDocument']} })
    change_requests: Optional[list[ChangeRequest]] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['ProjectDomainDocument']} })
    raid_entries: Optional[list[RaidEntry]] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['ProjectDomainDocument']} })


class ProjectEnvelope(ConfiguredBaseModel):
    linkml_meta: ClassVar[LinkMLMeta] = LinkMLMeta({'from_schema': 'https://w3id.org/polymath/project-kernel'})

    project_id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['ProjectEnvelope']} })
    title: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['ProjectEnvelope',
                       'WorkPackageMetrics',
                       'ChangeRequest',
                       'RaidEntry']} })
    business_case_summary: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['ProjectEnvelope']} })
    target_roi_pct: Optional[float] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['ProjectEnvelope']} })
    budget_at_completion_usd: float = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['ProjectEnvelope']} })
    schedule_tolerance_pct: float = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['ProjectEnvelope']} })
    cost_tolerance_pct: float = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['ProjectEnvelope']} })
    target_finish_ms: Optional[int] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['ProjectEnvelope']} })
    stage_gates: Optional[list[str]] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['ProjectEnvelope']} })
    stakeholders: Optional[list[StakeholderEntry]] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['ProjectEnvelope']} })


class StakeholderEntry(ConfiguredBaseModel):
    linkml_meta: ClassVar[LinkMLMeta] = LinkMLMeta({'from_schema': 'https://w3id.org/polymath/project-kernel'})

    id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['StakeholderEntry', 'RaidEntry']} })
    name: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['StakeholderEntry']} })
    role_id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['StakeholderEntry']} })
    power_level: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['StakeholderEntry']} })
    interest_level: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['StakeholderEntry']} })
    raci_default: RaciRole = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['StakeholderEntry']} })


class WorkPackageMetrics(ConfiguredBaseModel):
    linkml_meta: ClassVar[LinkMLMeta] = LinkMLMeta({'from_schema': 'https://w3id.org/polymath/project-kernel'})

    work_package_id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['WorkPackageMetrics']} })
    title: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['ProjectEnvelope',
                       'WorkPackageMetrics',
                       'ChangeRequest',
                       'RaidEntry']} })
    optimistic_ms: Optional[int] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['WorkPackageMetrics']} })
    most_likely_ms: Optional[int] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['WorkPackageMetrics']} })
    pessimistic_ms: Optional[int] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['WorkPackageMetrics']} })
    planned_cost_usd: Optional[float] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['WorkPackageMetrics']} })
    actual_cost_usd: Optional[float] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['WorkPackageMetrics']} })


class ProjectBaseline(ConfiguredBaseModel):
    linkml_meta: ClassVar[LinkMLMeta] = LinkMLMeta({'from_schema': 'https://w3id.org/polymath/project-kernel'})

    baseline_id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['ProjectBaseline']} })
    pack_id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['ProjectBaseline', 'ChangeRequest']} })
    frozen_at_utc: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['ProjectBaseline']} })
    baseline_duration_ms: int = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['ProjectBaseline']} })
    baseline_bac_usd: float = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['ProjectBaseline']} })
    work_item_ids: Optional[list[str]] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['ProjectBaseline']} })
    snapshot_hash: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['ProjectBaseline']} })


class ChangeRequest(ConfiguredBaseModel):
    linkml_meta: ClassVar[LinkMLMeta] = LinkMLMeta({'from_schema': 'https://w3id.org/polymath/project-kernel'})

    cr_id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['ChangeRequest']} })
    pack_id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['ProjectBaseline', 'ChangeRequest']} })
    title: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['ProjectEnvelope',
                       'WorkPackageMetrics',
                       'ChangeRequest',
                       'RaidEntry']} })
    reason: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['ChangeRequest']} })
    requested_by_role: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['ChangeRequest']} })
    status: ChangeRequestStatus = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['ChangeRequest']} })
    schedule_delta_ms: int = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['ChangeRequest']} })
    cost_delta_usd: float = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['ChangeRequest']} })
    stale_impact_count: int = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['ChangeRequest']} })
    decision_note: Optional[str] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['ChangeRequest']} })


class RaidEntry(ConfiguredBaseModel):
    linkml_meta: ClassVar[LinkMLMeta] = LinkMLMeta({'from_schema': 'https://w3id.org/polymath/project-kernel'})

    id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['StakeholderEntry', 'RaidEntry']} })
    category: RaidCategory = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['RaidEntry']} })
    title: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['ProjectEnvelope',
                       'WorkPackageMetrics',
                       'ChangeRequest',
                       'RaidEntry']} })
    severity: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['RaidEntry']} })
    owner_role: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['RaidEntry']} })
    source_ref: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['RaidEntry']} })
    mitigation: Optional[str] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['RaidEntry']} })


# Model rebuild
# see https://pydantic-docs.helpmanual.io/usage/models/#rebuilding-a-model
ProjectDomainDocument.model_rebuild()
ProjectEnvelope.model_rebuild()
StakeholderEntry.model_rebuild()
WorkPackageMetrics.model_rebuild()
ProjectBaseline.model_rebuild()
ChangeRequest.model_rebuild()
RaidEntry.model_rebuild()
