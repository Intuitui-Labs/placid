package sdlcrules

#SdlcGovernancePolicy: {
	maxCoreCapabilitySlots:  int & >=1 & <=5
	maxReworkHops:           int & >=1 & <=3
	forbidSelfCertification: bool & true
	requireCleanSnapshotQa:  bool & true
	requireProvenanceSha256: bool & true
	requireTestsExecutedGt0: bool & true
}

sdlcPolicy: #SdlcGovernancePolicy & {
	maxCoreCapabilitySlots:  5
	maxReworkHops:           2
	forbidSelfCertification: true
	requireCleanSnapshotQa:  true
	requireProvenanceSha256: true
	requireTestsExecutedGt0: true
}
