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


linkml_meta = LinkMLMeta({'default_prefix': 'br',
     'default_range': 'string',
     'description': "Explicit bridge relators connecting Placid's Meta-Substrate "
                    '(meta-kernel), the Project Management Ontology '
                    '(project-kernel), and the Software Development Lifecycle '
                    'Ontology (sdlc-kernel + L3 code-graph) for governed software '
                    'delivery.',
     'id': 'https://w3id.org/polymath/sdlc-project-bridge',
     'imports': ['linkml:types'],
     'name': 'sdlc_project_bridge',
     'prefixes': {'br': {'prefix_prefix': 'br',
                         'prefix_reference': 'https://w3id.org/polymath/sdlc-project-bridge#'},
                  'cgo': {'prefix_prefix': 'cgo',
                          'prefix_reference': 'https://w3id.org/polymath/code-graph-ontology#'},
                  'linkml': {'prefix_prefix': 'linkml',
                             'prefix_reference': 'https://w3id.org/linkml/'},
                  'pmk': {'prefix_prefix': 'pmk',
                          'prefix_reference': 'https://w3id.org/polymath/meta-kernel#'},
                  'prj': {'prefix_prefix': 'prj',
                          'prefix_reference': 'https://w3id.org/polymath/project-kernel#'},
                  'sdlc': {'prefix_prefix': 'sdlc',
                           'prefix_reference': 'https://w3id.org/polymath/sdlc-kernel#'}},
     'source_file': 'C:\\projects\\placid\\ontology\\sdlc-project-bridge.linkml.yaml',
     'title': 'Placid Software Project Bridge Ontology'} )


class SoftwareProjectBridgeDocument(ConfiguredBaseModel):
    linkml_meta: ClassVar[LinkMLMeta] = LinkMLMeta({'from_schema': 'https://w3id.org/polymath/sdlc-project-bridge',
         'tree_root': True})

    schema_version: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['SoftwareProjectBridgeDocument']} })
    generated_at: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['SoftwareProjectBridgeDocument']} })
    deliverable_realizations: Optional[list[DeliverableRealization]] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['SoftwareProjectBridgeDocument']} })
    work_assignment_bridges: Optional[list[WorkAssignmentBridge]] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['SoftwareProjectBridgeDocument']} })
    verified_ev_claims: Optional[list[VerifiedEarnedValueClaim]] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['SoftwareProjectBridgeDocument']} })
    stage_airlock_bridges: Optional[list[StageAirlockBridge]] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['SoftwareProjectBridgeDocument']} })
    assumption_ruling_bridges: Optional[list[AssumptionRulingBridge]] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['SoftwareProjectBridgeDocument']} })
    change_impact_bridges: Optional[list[ChangeImpactBridge]] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['SoftwareProjectBridgeDocument']} })


class DeliverableRealization(ConfiguredBaseModel):
    linkml_meta: ClassVar[LinkMLMeta] = LinkMLMeta({'from_schema': 'https://w3id.org/polymath/sdlc-project-bridge'})

    id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['DeliverableRealization',
                       'WorkAssignmentBridge',
                       'VerifiedEarnedValueClaim',
                       'StageAirlockBridge',
                       'AssumptionRulingBridge',
                       'ChangeImpactBridge']} })
    project_deliverable_id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['DeliverableRealization']} })
    sdlc_artifact_id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['DeliverableRealization']} })
    code_node_refs: Optional[list[str]] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['DeliverableRealization']} })


class WorkAssignmentBridge(ConfiguredBaseModel):
    linkml_meta: ClassVar[LinkMLMeta] = LinkMLMeta({'from_schema': 'https://w3id.org/polymath/sdlc-project-bridge'})

    id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['DeliverableRealization',
                       'WorkAssignmentBridge',
                       'VerifiedEarnedValueClaim',
                       'StageAirlockBridge',
                       'AssumptionRulingBridge',
                       'ChangeImpactBridge']} })
    work_package_id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['WorkAssignmentBridge', 'VerifiedEarnedValueClaim']} })
    assignment_binding_id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['WorkAssignmentBridge']} })
    placid_work_item_id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['WorkAssignmentBridge']} })


class VerifiedEarnedValueClaim(ConfiguredBaseModel):
    linkml_meta: ClassVar[LinkMLMeta] = LinkMLMeta({'from_schema': 'https://w3id.org/polymath/sdlc-project-bridge'})

    id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['DeliverableRealization',
                       'WorkAssignmentBridge',
                       'VerifiedEarnedValueClaim',
                       'StageAirlockBridge',
                       'AssumptionRulingBridge',
                       'ChangeImpactBridge']} })
    work_package_id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['WorkAssignmentBridge', 'VerifiedEarnedValueClaim']} })
    verification_claim_id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['VerifiedEarnedValueClaim']} })
    provenance_id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['VerifiedEarnedValueClaim']} })
    earned_value_usd: float = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['VerifiedEarnedValueClaim']} })
    author_neq_verifier: bool = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['VerifiedEarnedValueClaim']} })


class StageAirlockBridge(ConfiguredBaseModel):
    linkml_meta: ClassVar[LinkMLMeta] = LinkMLMeta({'from_schema': 'https://w3id.org/polymath/sdlc-project-bridge'})

    id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['DeliverableRealization',
                       'WorkAssignmentBridge',
                       'VerifiedEarnedValueClaim',
                       'StageAirlockBridge',
                       'AssumptionRulingBridge',
                       'ChangeImpactBridge']} })
    stage_gate_id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['StageAirlockBridge']} })
    handoff_gate_id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['StageAirlockBridge']} })


class AssumptionRulingBridge(ConfiguredBaseModel):
    linkml_meta: ClassVar[LinkMLMeta] = LinkMLMeta({'from_schema': 'https://w3id.org/polymath/sdlc-project-bridge'})

    id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['DeliverableRealization',
                       'WorkAssignmentBridge',
                       'VerifiedEarnedValueClaim',
                       'StageAirlockBridge',
                       'AssumptionRulingBridge',
                       'ChangeImpactBridge']} })
    raid_entry_id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['AssumptionRulingBridge']} })
    ruling_id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['AssumptionRulingBridge']} })


class ChangeImpactBridge(ConfiguredBaseModel):
    linkml_meta: ClassVar[LinkMLMeta] = LinkMLMeta({'from_schema': 'https://w3id.org/polymath/sdlc-project-bridge'})

    id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['DeliverableRealization',
                       'WorkAssignmentBridge',
                       'VerifiedEarnedValueClaim',
                       'StageAirlockBridge',
                       'AssumptionRulingBridge',
                       'ChangeImpactBridge']} })
    cr_id: str = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['ChangeImpactBridge']} })
    impact_edge_ids: Optional[list[str]] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['ChangeImpactBridge']} })
    staleness_target_ids: Optional[list[str]] = Field(default=None, json_schema_extra = { "linkml_meta": {'domain_of': ['ChangeImpactBridge']} })
    schedule_delta_ms: int = Field(default=..., json_schema_extra = { "linkml_meta": {'domain_of': ['ChangeImpactBridge']} })


# Model rebuild
# see https://pydantic-docs.helpmanual.io/usage/models/#rebuilding-a-model
SoftwareProjectBridgeDocument.model_rebuild()
DeliverableRealization.model_rebuild()
WorkAssignmentBridge.model_rebuild()
VerifiedEarnedValueClaim.model_rebuild()
StageAirlockBridge.model_rebuild()
AssumptionRulingBridge.model_rebuild()
ChangeImpactBridge.model_rebuild()
