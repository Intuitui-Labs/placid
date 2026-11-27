//! Shared pure-Rust domain core for the Unified Multi-Perspective Graph Engine.
//!
//! Designed with zero heavy runtime dependencies so the exact same logic can be
//! bound across ecosystems via:
//!   - UniFFI (`#[uniffi::export]`) -> Python, Swift, Kotlin, Ruby
//!   - PyO3 + maturin (`#[pyfunction]`) -> CPython 3.14 server hot path
//!   - NAPI-RS (`#[napi]`) -> Node.js / TypeScript desktop & tooling

use std::collections::{BTreeMap, BTreeSet, VecDeque};

/// Navigation graph specification for a single UI screen inside the `ux` facet.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ScreenNavRule {
    pub screen_id: String,
    pub back_target: Option<String>,
    pub error_fallback: Option<String>,
    pub targets: Vec<String>,
}

/// Deterministic Poka-Yoke gate verifying screen reachability and back-stack invariants:
/// 1. `initial_screen_id` exists in `screens`.
/// 2. Every non-initial screen declares a valid `back_target` != itself.
/// 3. Every transition target and `error_fallback` resolves to an existing screen.
/// 4. Zero orphan/unreachable screens from `initial_screen_id`.
pub fn verify_navigation_backstack_invariants(
    initial_screen_id: &str,
    screens: &[ScreenNavRule],
) -> Result<(), Vec<String>> {
    let by_id: BTreeMap<&str, &ScreenNavRule> =
        screens.iter().map(|s| (s.screen_id.as_str(), s)).collect();
    let mut errors = Vec::new();

    if !by_id.contains_key(initial_screen_id) {
        errors.push(format!("initial_screen_id '{initial_screen_id}' missing from screens"));
        return Err(errors);
    }

    for s in screens {
        if s.screen_id != initial_screen_id {
            match s.back_target.as_deref() {
                None => errors.push(format!("screen '{}' missing explicit back_target", s.screen_id)),
                Some(bt) if bt == s.screen_id => {
                    errors.push(format!("screen '{}' cannot set back_target to itself", s.screen_id))
                }
                Some(bt) if !by_id.contains_key(bt) => {
                    errors.push(format!("screen '{}' back_target '{bt}' does not exist", s.screen_id))
                }
                _ => {}
            }
        }
        if let Some(err_t) = s.error_fallback.as_deref() {
            if !by_id.contains_key(err_t) {
                errors.push(format!(
                    "screen '{}' error_fallback '{err_t}' does not exist",
                    s.screen_id
                ));
            }
        }
        for t in &s.targets {
            if !by_id.contains_key(t.as_str()) {
                errors.push(format!(
                    "screen '{}' transition target '{t}' does not exist",
                    s.screen_id
                ));
            }
        }
    }

    let mut visited: BTreeSet<&str> = BTreeSet::new();
    let mut queue: VecDeque<&str> = VecDeque::new();
    visited.insert(initial_screen_id);
    queue.push_back(initial_screen_id);

    while let Some(curr) = queue.pop_front() {
        if let Some(rule) = by_id.get(curr) {
            for t in &rule.targets {
                if by_id.contains_key(t.as_str()) && visited.insert(t.as_str()) {
                    queue.push_back(t.as_str());
                }
            }
            if let Some(err_t) = rule.error_fallback.as_deref() {
                if by_id.contains_key(err_t) && visited.insert(err_t) {
                    queue.push_back(err_t);
                }
            }
        }
    }

    for s in screens {
        if !visited.contains(s.screen_id.as_str()) {
            errors.push(format!("orphan unreachable screen '{}'", s.screen_id));
        }
    }

    if errors.is_empty() {
        Ok(())
    } else {
        Err(errors)
    }
}

/// Structured outcome of zero-trust field scoping for a graph node boundary.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ScopePartition {
    pub kept_keys: Vec<String>,
    pub stripped_keys: Vec<String>,
}

/// Filters incoming payload keys strictly against the node's ArchitectPerspective contract.
///
/// Export pattern for FFI:
///   - UniFFI: `#[uniffi::export]` (after deriving `uniffi::Record` on `ScopePartition`)
///   - PyO3:   `#[pyfunction]`
///   - NAPI:   `#[napi]`
pub fn enforce_zero_trust_scope(payload_keys: &[String], allowed_keys: &[String]) -> ScopePartition {
    let allowed: BTreeSet<&str> = allowed_keys.iter().map(String::as_str).collect();
    let mut kept_keys = Vec::new();
    let mut stripped_keys = Vec::new();

    for key in payload_keys {
        if allowed.contains(key.as_str()) {
            kept_keys.push(key.clone());
        } else {
            stripped_keys.push(key.clone());
        }
    }

    kept_keys.sort();
    stripped_keys.sort();
    ScopePartition {
        kept_keys,
        stripped_keys,
    }
}

/// Deterministic Tier-1 tabular risk scoring kernel clamped to [0.0, 1.0].
pub fn compute_deterministic_risk_score(
    vendor_verified: bool,
    amount_usd: f64,
    vendor_tenure_days: u32,
    historical_disputes: u32,
) -> f64 {
    let mut score = 0.12_f64;
    if !vendor_verified {
        score += 0.38;
    }
    if amount_usd > 20_000.0 {
        score += 0.18;
    }
    if vendor_tenure_days < 90 {
        score += 0.15;
    }
    let dispute_penalty = ((historical_disputes as f64) * 0.12).min(0.25);
    score += dispute_penalty;

    let clamped = score.clamp(0.0, 1.0);
    (clamped * 1000.0).round() / 1000.0
}

/// Computes a deterministic 64-bit FNV-1a audit digest for an immutable DecisionReceipt.
/// Links Layer-0/Layer-1 identity, BA rule version, router tier, and final decision.
pub fn sign_decision_receipt_fnv1a(
    trace_id: &str,
    node_id: &str,
    rule_version: &str,
    router_tier: &str,
    decision: &str,
) -> String {
    const FNV_OFFSET_BASIS: u64 = 0xcbf2_9ce4_8422_2325;
    const FNV_PRIME: u64 = 0x0100_0000_01b3;

    let canonical = format!(
        "{trace_id}|{node_id}|{rule_version}|{router_tier}|{decision}"
    );
    let mut hash = FNV_OFFSET_BASIS;
    for byte in canonical.as_bytes() {
        hash ^= u64::from(*byte);
        hash = hash.wrapping_mul(FNV_PRIME);
    }
    format!("fnv1a64:{hash:016x}")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn scope_filter_strips_unlisted_fields_deterministically() {
        let payload = vec![
            "secret_internal_margin".to_string(),
            "amount_usd".to_string(),
            "vendor_verified".to_string(),
        ];
        let allowed = vec!["vendor_verified".to_string(), "amount_usd".to_string()];

        let part = enforce_zero_trust_scope(&payload, &allowed);
        assert_eq!(part.kept_keys, vec!["amount_usd", "vendor_verified"]);
        assert_eq!(part.stripped_keys, vec!["secret_internal_margin"]);
    }

    #[test]
    fn risk_score_respects_bounds_and_expected_weights() {
        let low = compute_deterministic_risk_score(true, 12_000.0, 240, 0);
        assert!((low - 0.12).abs() < f64::EPSILON);

        let high = compute_deterministic_risk_score(false, 48_000.0, 30, 0);
        assert!((high - 0.83).abs() < f64::EPSILON);

        let capped = compute_deterministic_risk_score(false, 250_000.0, 1, 10);
        assert!((capped - 1.0).abs() < f64::EPSILON);
    }

    #[test]
    fn fnv1a_receipt_signature_is_deterministic_and_sensitive() {
        let sig1 = sign_decision_receipt_fnv1a(
            "trace_001",
            "node_l1_policy_router",
            "v1.0.0",
            "tier0_jdm",
            "auto_approve",
        );
        let sig2 = sign_decision_receipt_fnv1a(
            "trace_001",
            "node_l1_policy_router",
            "v1.0.0",
            "tier0_jdm",
            "auto_approve",
        );
        let tampered = sign_decision_receipt_fnv1a(
            "trace_001",
            "node_l1_policy_router",
            "v1.0.0",
            "tier0_jdm",
            "auto_reject",
        );

        assert_eq!(sig1, sig2);
        assert!(sig1.starts_with("fnv1a64:"));
        assert_ne!(sig1, tampered);
    }

    #[test]
    fn navigation_backstack_verifies_valid_and_rejects_broken_graphs() {
        let valid = vec![
            ScreenNavRule {
                screen_id: "vendor_list".into(),
                back_target: None,
                error_fallback: Some("vendor_list".into()),
                targets: vec!["kyc_review".into()],
            },
            ScreenNavRule {
                screen_id: "kyc_review".into(),
                back_target: Some("vendor_list".into()),
                error_fallback: Some("vendor_list".into()),
                targets: vec!["payout_confirm".into()],
            },
            ScreenNavRule {
                screen_id: "payout_confirm".into(),
                back_target: Some("vendor_list".into()),
                error_fallback: Some("kyc_review".into()),
                targets: vec![],
            },
        ];
        assert!(verify_navigation_backstack_invariants("vendor_list", &valid).is_ok());

        let broken = vec![
            ScreenNavRule {
                screen_id: "vendor_list".into(),
                back_target: None,
                error_fallback: None,
                targets: vec!["kyc_review".into()],
            },
            ScreenNavRule {
                screen_id: "kyc_review".into(),
                back_target: None,
                error_fallback: None,
                targets: vec![],
            },
            ScreenNavRule {
                screen_id: "orphan_modal".into(),
                back_target: Some("ghost_screen".into()),
                error_fallback: None,
                targets: vec![],
            },
        ];
        let errs = verify_navigation_backstack_invariants("vendor_list", &broken).unwrap_err();
        assert_eq!(errs.len(), 3);
    }
}
