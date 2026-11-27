"""
Dynamic Role Registry
=====================
Discovers, instantiates, and manages modular role packages.
Allows adding new roles (e.g. security_auditor, devops) without touching core engine logic.
"""

from __future__ import annotations

from typing import Any
from roles.base import RoleProtocol
from roles.pm.role import PMRole
from roles.ba.role import BARole
from roles.architect.role import ArchitectRole
from roles.ux.role import UXRole
from roles.dev.role import DevRole
from roles.qa.role import QARole


class RoleRegistry:
    def __init__(self) -> None:
        self._roles: dict[str, RoleProtocol] = {}
        # Pre-register standard 6 roles
        self.register(PMRole())
        self.register(BARole())
        self.register(ArchitectRole())
        self.register(UXRole())
        self.register(DevRole())
        self.register(QARole())

    def register(self, role: RoleProtocol) -> None:
        self._roles[role.role_id] = role

    def get(self, role_id: str) -> RoleProtocol:
        # Support aliases like 'runtime' -> 'dev', 'verified' -> 'qa'
        alias_map = {"runtime": "dev", "verified": "qa", "qa_audit": "qa"}
        canonical_id = alias_map.get(role_id, role_id)
        if canonical_id not in self._roles:
            raise KeyError(f"Role '{role_id}' is not registered in RoleRegistry.")
        return self._roles[canonical_id]

    def list_roles(self) -> list[RoleProtocol]:
        return list(self._roles.values())

    def get_station_mapping(self) -> dict[str, str]:
        return {
            "pm": "pm",
            "ba": "ba",
            "architect": "architect",
            "ux": "ux",
            "runtime": "dev",
            "verified": "qa",
        }


# Global Registry Instance
ROLE_REGISTRY = RoleRegistry()
