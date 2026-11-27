"""
Placid Spec-Driven Development (SDD) EARS Requirements Parser
==============================================================
Parses business and system requirements according to Easy Approach to Requirements Syntax (EARS).
Fuses AWS Kiro & Tessl lineage:
  requirements.md (EARS) -> design.md (Contracts) -> tasks.md (<100 LoC atomic work units)
"""

from __future__ import annotations

import re
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field

EARSPatternType = Literal[
    "ubiquitous",
    "event_driven",
    "state_driven",
    "optional",
    "unwanted",
    "complex"
]


class EARSRequirement(BaseModel):
    req_id: str
    pattern: EARSPatternType
    raw_text: str
    system_name: str
    system_response: str
    trigger: Optional[str] = None
    state: Optional[str] = None
    feature: Optional[str] = None
    error_condition: Optional[str] = None
    priority: Literal["P0", "P1", "P2"] = "P1"
    station_id: int = 1  # Station 1 (Intake) through Station 6


class SDDTask(BaseModel):
    task_id: str
    req_id: str
    title: str
    description: str
    assigned_role: str = "DevAgent"
    estimated_loc: int = Field(default=50, le=100, description="Atomic work unit must be <= 100 LoC")
    verification_criteria: str
    completed: bool = False


class SDDParseRequest(BaseModel):
    markdown_content: str


class SDDDocumentBundle(BaseModel):
    requirements: List[EARSRequirement]
    tasks: List[SDDTask]
    summary: Dict[str, Any]


class EARSParser:
    """
    High-precision EARS syntax parser recognizing:
      - Ubiquitous: 'The <system> shall <response>'
      - Event-driven: 'When <trigger>, the <system> shall <response>'
      - State-driven: 'While <state>, the <system> shall <response>'
      - Optional: 'Where <feature>, the <system> shall <response>'
      - Unwanted: 'If <error>, then the <system> shall <response>'
    """

    # Compiled EARS Regex Patterns
    RE_EVENT = re.compile(
        r"^(?:When|Upon)\s+(?P<trigger>.+?),\s+(?:the\s+)?(?P<system>[A-Za-z0-9_\-\s]+?)\s+shall\s+(?P<response>.+?)\.?$",
        re.IGNORECASE
    )
    RE_STATE = re.compile(
        r"^While\s+(?P<state>.+?),\s+(?:the\s+)?(?P<system>[A-Za-z0-9_\-\s]+?)\s+shall\s+(?P<response>.+?)\.?$",
        re.IGNORECASE
    )
    RE_OPTIONAL = re.compile(
        r"^Where\s+(?P<feature>.+?),\s+(?:the\s+)?(?P<system>[A-Za-z0-9_\-\s]+?)\s+shall\s+(?P<response>.+?)\.?$",
        re.IGNORECASE
    )
    RE_UNWANTED = re.compile(
        r"^If\s+(?P<error>.+?),\s+then\s+(?:the\s+)?(?P<system>[A-Za-z0-9_\-\s]+?)\s+shall\s+(?P<response>.+?)\.?$",
        re.IGNORECASE
    )
    RE_UBIQUITOUS = re.compile(
        r"^(?:The\s+)?(?P<system>[A-Za-z0-9_\-\s]+?)\s+shall\s+(?P<response>.+?)\.?$",
        re.IGNORECASE
    )

    @classmethod
    def parse_clause(cls, text: str, req_id: str = "REQ-001") -> EARSRequirement:
        """Parses a single requirement clause into an EARSRequirement model."""
        clean = text.strip()
        # Strip bullet points or leading numbers
        clean = re.sub(r"^[\*\-\d\.\)\s]+", "", clean).strip()
        # Strip leading requirement IDs like [REQ-PAY-01], REQ-001:, or ID:
        clean = re.sub(r"^(?:\[[A-Za-z0-9_\-]+\]|REQ-[A-Za-z0-9_\-]+:?|[A-Za-z0-9_\-]+:)\s*", "", clean, flags=re.IGNORECASE).strip()

        # 1. Event-driven
        m = cls.RE_EVENT.match(clean)
        if m:
            return EARSRequirement(
                req_id=req_id,
                pattern="event_driven",
                raw_text=clean,
                system_name=m.group("system").strip(),
                system_response=m.group("response").strip(),
                trigger=m.group("trigger").strip(),
            )

        # 2. State-driven
        m = cls.RE_STATE.match(clean)
        if m:
            return EARSRequirement(
                req_id=req_id,
                pattern="state_driven",
                raw_text=clean,
                system_name=m.group("system").strip(),
                system_response=m.group("response").strip(),
                state=m.group("state").strip(),
            )

        # 3. Optional
        m = cls.RE_OPTIONAL.match(clean)
        if m:
            return EARSRequirement(
                req_id=req_id,
                pattern="optional",
                raw_text=clean,
                system_name=m.group("system").strip(),
                system_response=m.group("response").strip(),
                feature=m.group("feature").strip(),
            )

        # 4. Unwanted / Error Handling
        m = cls.RE_UNWANTED.match(clean)
        if m:
            return EARSRequirement(
                req_id=req_id,
                pattern="unwanted",
                raw_text=clean,
                system_name=m.group("system").strip(),
                system_response=m.group("response").strip(),
                error_condition=m.group("error").strip(),
            )

        # 5. Ubiquitous
        m = cls.RE_UBIQUITOUS.match(clean)
        if m:
            return EARSRequirement(
                req_id=req_id,
                pattern="ubiquitous",
                raw_text=clean,
                system_name=m.group("system").strip(),
                system_response=m.group("response").strip(),
            )

        # Fallback to general complex requirement
        return EARSRequirement(
            req_id=req_id,
            pattern="complex",
            raw_text=clean,
            system_name="System",
            system_response=clean,
        )

    @classmethod
    def parse_markdown(cls, markdown_content: str) -> List[EARSRequirement]:
        """Extracts and parses all EARS requirements from a markdown document."""
        requirements = []
        counter = 1

        for line in markdown_content.splitlines():
            line_str = line.strip()
            if not line_str or line_str.startswith("#"):
                continue

            # Look for lines containing 'shall'
            if "shall" in line_str.lower():
                # Extract requirement ID if present like [REQ-101] or REQ-01:
                id_match = re.search(r"\[?(REQ-[A-Za-z0-9_\-]+)\]?", line_str, re.IGNORECASE)
                req_id = id_match.group(1).upper() if id_match else f"REQ-{counter:03d}"
                req = cls.parse_clause(line_str, req_id=req_id)
                requirements.append(req)
                counter += 1

        return requirements

    @classmethod
    def decompose_into_tasks(cls, requirements: List[EARSRequirement]) -> List[SDDTask]:
        """
        Decomposes EARS requirements into atomic work units (<100 LoC).
        Each task cites its parent requirement ID and provides a deterministic test condition.
        """
        tasks = []
        for i, req in enumerate(requirements, 1):
            t_id = f"TASK-{i:03d}"
            title = f"Implement: {req.system_name} - {req.system_response[:40]}"

            desc = f"Requirement [{req.req_id}] ({req.pattern}): {req.raw_text}"
            if req.trigger:
                desc += f"\nTrigger: {req.trigger}"
            if req.state:
                desc += f"\nState: {req.state}"
            if req.error_condition:
                desc += f"\nError condition: {req.error_condition}"

            # Strict verification criteria
            verification = f"Unit test asserting that when condition ({req.trigger or req.state or 'invocation'}) occurs, {req.system_name} executes: {req.system_response}."

            tasks.append(SDDTask(
                task_id=t_id,
                req_id=req.req_id,
                title=title,
                description=desc,
                assigned_role="DevAgent",
                estimated_loc=min(85, max(25, len(req.system_response) // 2)),
                verification_criteria=verification,
                completed=False
            ))
        return tasks

    @classmethod
    def compile_sdd_bundle(cls, markdown_content: str) -> SDDDocumentBundle:
        """Compiles raw specification into a complete Spec-Driven Development bundle."""
        reqs = cls.parse_markdown(markdown_content)
        tasks = cls.decompose_into_tasks(reqs)

        patterns_count = {}
        for r in reqs:
            patterns_count[r.pattern] = patterns_count.get(r.pattern, 0) + 1

        summary = {
            "total_requirements": len(reqs),
            "total_tasks": len(tasks),
            "patterns_distribution": patterns_count,
            "max_task_loc": max([t.estimated_loc for t in tasks]) if tasks else 0,
            "ears_compliance_rate": f"{round((len([r for r in reqs if r.pattern != 'complex']) / max(1, len(reqs))) * 100, 1)}%"
        }

        return SDDDocumentBundle(
            requirements=reqs,
            tasks=tasks,
            summary=summary
        )
