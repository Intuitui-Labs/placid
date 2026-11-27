import { describe, expect, it } from 'vitest';
import {
  CANONICAL_HANDOFF_GATES,
  CANONICAL_REWORK_ROUTES,
  resolveRoleProfile,
  SDLC_ROLE_PROFILES,
} from '../roleProfiles.js';
import { AuthorityClass, SdlcArtifactKind } from '../generated/sdlc-kernel.types.js';
import { ChangeRequestStatus, RaidCategory, RaciRole } from '../generated/project-kernel.types.js';
import type { VerifiedEarnedValueClaim } from '../generated/sdlc-project-bridge.types.js';

describe('SDLC Ontology Role Profiles', () => {
  it('defines all 20 SDLC roles with bounded core capability slots (1..5)', () => {
    const profiles = Object.values(SDLC_ROLE_PROFILES);
    expect(profiles).toHaveLength(20);

    for (const profile of profiles) {
      expect(profile.core_capability_slots.length).toBeGreaterThanOrEqual(1);
      expect(profile.core_capability_slots.length).toBeLessThanOrEqual(5);
      expect(profile.owned_artifact_kinds.length).toBeGreaterThanOrEqual(1);
      expect(profile.exit_gate_checks.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('enforces separation of duties between implementers and independent verifiers', () => {
    for (const profile of Object.values(SDLC_ROLE_PROFILES)) {
      if (profile.authority_class === AuthorityClass.implementer) {
        expect(profile.owned_artifact_kinds).not.toContain(SdlcArtifactKind.verification_evidence);
        expect(profile.forbidden_mutations).toContain('verification_evidence');
      }
      if (profile.authority_class === AuthorityClass.independent_verifier) {
        expect(profile.owned_artifact_kinds).toEqual([SdlcArtifactKind.verification_evidence]);
        expect(profile.forbidden_mutations).toContain('implementation_code');
      }
    }
  });

  it('resolves legacy role aliases and validates bounded rework routes', () => {
    expect(resolveRoleProfile('dev').role_id).toBe('backend_dev');
    expect(resolveRoleProfile('runtime').role_id).toBe('backend_dev');
    expect(resolveRoleProfile('verified').role_id).toBe('qa');
    expect(() => resolveRoleProfile('non_existent_role')).toThrow();

    expect(CANONICAL_HANDOFF_GATES.length).toBeGreaterThanOrEqual(5);
    for (const r of CANONICAL_REWORK_ROUTES) {
      expect(r.max_rework_hops).toBeGreaterThanOrEqual(1);
      expect(r.max_rework_hops).toBeLessThanOrEqual(3);
    }

    // Verify orthogonal ontology separation (project-kernel + bridge)
    expect(RaidCategory.assumption).toBe('assumption');
    expect(ChangeRequestStatus.under_review).toBe('under_review');
    expect(RaciRole.A).toBe('A');
    const evBridge: VerifiedEarnedValueClaim = {
      id: 'ev_claim_1',
      work_package_id: 'wbs_impl_worktree',
      verification_claim_id: 'vc_1',
      provenance_id: 'prov_1',
      earned_value_usd: 3200,
      author_neq_verifier: true,
    };
    expect(evBridge.author_neq_verifier).toBe(true);
  });
});
