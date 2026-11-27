import type { MetaAtlasStore } from '../db.js';
import { getPackOrActive, jsonResponse } from '../httpHelpers.js';
import { runZenJdmCheck } from '../verifiers.js';
import {
  CANONICAL_HANDOFF_GATES,
  CANONICAL_REWORK_ROUTES,
  resolveRoleProfile,
  SDLC_ROLE_PROFILES,
} from '../../pipeline/roleProfiles.js';

export async function handleSdlcRoutes(
  req: Request,
  url: URL,
  ctx: {
    repoRoot: string;
    store: MetaAtlasStore;
  }
): Promise<Response | null> {
  const { pathname } = url;
  const { repoRoot, store } = ctx;

  if (pathname === '/api/engine/sdlc-context' && req.method === 'GET') {
    const roleParam = url.searchParams.get('role');
    const packId = url.searchParams.get('pack') ?? (store.getPackManifest('sdlc') ? 'sdlc' : getPackOrActive(store, url));
    const atoms = store.listAtoms(packId);
    const holons = store.listHolons(packId);
    const relators = store.listRelators(packId);

    if (!roleParam) {
      return jsonResponse({
        packId,
        roles: Object.values(SDLC_ROLE_PROFILES),
        handoffGates: CANONICAL_HANDOFF_GATES,
        reworkRoutes: CANONICAL_REWORK_ROUTES,
        atomCount: atoms.length,
        holonCount: holons.length,
        relatorCount: relators.length,
      });
    }

    try {
      const profile = resolveRoleProfile(roleParam);
      const authorityHolon = holons.find((h) => h.id === `auth_${profile.authority_class}`) ?? null;
      const coreCapabilities = profile.core_capability_slots.map(
        (capId) => holons.find((h) => h.id === capId) ?? { id: capId, label: capId, category: 'core' }
      );
      const ondemandCapabilities = profile.ondemand_capability_slots.map(
        (capId) => holons.find((h) => h.id === capId) ?? { id: capId, label: capId, category: 'cli_ondemand' }
      );
      const outgoingGates = CANONICAL_HANDOFF_GATES.filter((g) => g.from_role === profile.role_id);
      const incomingGates = CANONICAL_HANDOFF_GATES.filter((g) => g.to_role === profile.role_id);
      const reworkRoutes = CANONICAL_REWORK_ROUTES.filter(
        (r) => r.from_role === profile.role_id || r.to_role === profile.role_id
      );

      return jsonResponse({
        packId,
        profile,
        authorityHolon,
        coreCapabilities,
        ondemandCapabilities,
        governingAtoms: atoms.filter((a) => a.ruling_status === 'R'),
        incomingGates,
        outgoingGates,
        reworkRoutes,
      });
    } catch (err) {
      return jsonResponse({ error: err instanceof Error ? err.message : String(err) }, 400);
    }
  }

  if (pathname === '/api/engine/role-route' && req.method === 'POST') {
    const sdlcManifest = store.getPackManifest('sdlc');
    const jdmPath = sdlcManifest?.verifiers?.jdm ?? 'ontology/packs/sdlc/role_router.jdm.json';
    const rawBody = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const payload: Record<string, unknown> = {
      change_kind: rawBody.change_kind ?? 'feature',
      blast_radius: typeof rawBody.blast_radius === 'number' ? rawBody.blast_radius : 12,
      touches_auth_or_schema: Boolean(rawBody.touches_auth_or_schema),
      severity: rawBody.severity ?? 'medium',
    };
    const res = await runZenJdmCheck(repoRoot, jdmPath, payload);
    const decision = (res.details.result ?? {}) as Record<string, unknown>;
    const rawRoles = Array.isArray(decision.activated_roles) ? (decision.activated_roles as string[]) : [];
    const roleProfiles = rawRoles
      .map((r) => {
        try {
          return resolveRoleProfile(r);
        } catch {
          return null;
        }
      })
      .filter(Boolean);
    return jsonResponse({
      passed: res.passed,
      input: payload,
      decision,
      roleProfiles,
      summary: res.summary,
    });
  }

  return null;
}
