module sdlc_invariants

sig Worker {}

sig Artifact {
  author: one Worker,
  stale: one Int,
  dependsOn: set Artifact
} {
  stale >= 0
  stale <= 1
}

sig VerificationClaim {
  subject: one Artifact,
  verifier: one Worker,
  cleanSnapshot: one Int
} {
  cleanSnapshot >= 0
  cleanSnapshot <= 1
}

// 1. Separation of Duties: no Worker may certify an Artifact they authored
pred NoSelfCertification {
  all c: VerificationClaim | c.verifier != c.subject.author
}

// 2. Acyclic Artifact dependency graph
pred AcyclicArtifacts {
  no a: Artifact | a in a.^dependsOn
}

// 3. Causal Staleness: if an upstream dependency is stale, downstream artifact must be stale
pred StalenessClosed {
  all a, b: Artifact | (a in b.dependsOn and a.stale = 1) implies b.stale = 1
}

// 4. Clean verification requires a non-stale artifact and clean snapshot
pred ValidVerificationRequiresCleanDeps[c: VerificationClaim] {
  c.cleanSnapshot = 1 and c.subject.stale = 0
}

assert CleanVerifiedImpliesCleanUpstreams {
  (NoSelfCertification and AcyclicArtifacts and StalenessClosed) implies
    (all c: VerificationClaim |
      ValidVerificationRequiresCleanDeps[c] implies
        (c.verifier != c.subject.author and (all u: c.subject.dependsOn | u.stale = 0)))
}

check CleanVerifiedImpliesCleanUpstreams for 4
run NoSelfCertification for 3
