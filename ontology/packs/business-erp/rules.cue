package erprules

#DiscountPolicy: {
	promoDiscount:    number & >=0 & <=0.25
	loyaltyDiscount:  number & >=0 & <=0.15
	maxCombinedCap:   number & <=0.30
	combinedDiscount: promoDiscount + loyaltyDiscount
	// Lattice constraint: combined discount can never violate margin floor
	_validCap: true & (combinedDiscount <= maxCombinedCap)
}

#TaxAndLeadTimeRuling: {
	region:           "LK" | "US" | "EU"
	vatRate:          number & >=0 & <=0.25
	supplierLeadDays: int & >=1 & <=30
	reorderPoint:     int & >=10
}

// Unified multi-source configuration (storefront promo + finance margin cap)
storefrontPolicy: #DiscountPolicy & {
	promoDiscount:   0.15
	loyaltyDiscount: 0.10
	maxCombinedCap:  0.30
}

operationsRuling: #TaxAndLeadTimeRuling & {
	region:           "LK"
	vatRate:          0.18
	supplierLeadDays: 5
	reorderPoint:     40
}
