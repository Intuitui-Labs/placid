module placid_invariants

sig Node {
  stale: one Int,
  dependsOn: set Node
} {
  stale >= 0
  stale <= 1
}

// Acyclic work dependency invariant
pred AcyclicDeps {
  no n: Node | n in n.^dependsOn
}

// Propagation invariant: if a dependency is stale, downstream dependent must also be stale
pred PropagationClosed {
  all a, b: Node | (a in b.dependsOn and a.stale = 1) implies b.stale = 1
}

assert CleanLeavesHaveCleanDeps {
  (AcyclicDeps and PropagationClosed) implies
    (all n: Node | n.stale = 0 implies (all d: n.dependsOn | d.stale = 0))
}

check CleanLeavesHaveCleanDeps for 4
run PropagationClosed for 4
