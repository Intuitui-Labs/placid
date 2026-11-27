package placidrules

#StationPolicy: {
	readOnlyDefault:   bool & true
	requireEtagOnEdit: bool & true
	requireRbacMatch:  bool & true
	maxHopDepth:       int & >=1 & <=10
}

runtimePolicy: #StationPolicy & {
	readOnlyDefault:   true
	requireEtagOnEdit: true
	requireRbacMatch:  true
	maxHopDepth:       6
}
