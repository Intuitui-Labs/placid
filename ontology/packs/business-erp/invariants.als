module erp_invariants

sig SKU {
  onHand: one Int,
  reserved: one Int
} {
  onHand >= 0
  reserved >= 0
  reserved <= onHand
}

sig Order {
  sku: one SKU,
  qty: one Int,
  confirmed: one Int // 1 = confirmed, 0 = draft
} {
  qty > 0
  confirmed >= 0
  confirmed <= 1
}

// Proposition P1: Every confirmed order must be covered by non-negative available stock
pred ValidAllocation {
  all o: Order | o.confirmed = 1 implies o.qty <= sub[o.sku.onHand, o.sku.reserved]
}

// Assertion: Available stock is always >= 0 whenever SKU invariants hold
assert AvailableStockNonNegative {
  all s: SKU | sub[s.onHand, s.reserved] >= 0
}

check AvailableStockNonNegative for 4 but 6 Int
run ValidAllocation for 3 but 6 Int
