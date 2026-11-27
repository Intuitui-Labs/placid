-- # Class: CodeGraphDocument
--     * Slot: id
--     * Slot: schema_version
--     * Slot: generated_at
--     * Slot: target_id
-- # Class: GraphNode
--     * Slot: id
--     * Slot: label
--     * Slot: kind
--     * Slot: parent_id Description: Optional parent node ID for hierarchical grouping (ELK / G6 combos / Cytoscape compound nodes)
--     * Slot: path Description: Workspace-relative file path
--     * Slot: package_name Description: Owning workspace package or app
--     * Slot: line
--     * Slot: source
--     * Slot: semantic_uri Description: Optional URI linking to NVIDIA Auto Ontology certified entity
--     * Slot: CodeGraphDocument_id Description: Autocreated FK slot
-- # Class: GraphEdge
--     * Slot: id
--     * Slot: from
--     * Slot: to
--     * Slot: relation
--     * Slot: layer
--     * Slot: source
--     * Slot: confidence
--     * Slot: circular
--     * Slot: rule_violation Description: Optional architectural rule name (e.g. from dependency-cruiser)
--     * Slot: CodeGraphDocument_id Description: Autocreated FK slot
-- # Class: Project
--     * Slot: id
--     * Slot: name
-- # Class: Requirement
--     * Slot: id
--     * Slot: description
-- # Class: Agent
--     * Slot: id
--     * Slot: name
-- # Class: SoftwareTask
--     * Slot: id
--     * Slot: title
--     * Slot: status
--     * Slot: assigned_agent
--     * Slot: requirement
--     * Slot: CodeGraphDocument_id Description: Autocreated FK slot
-- # Class: VerificationResult
--     * Slot: id
--     * Slot: task
--     * Slot: passed
--     * Slot: evidence_uri
-- # Class: Approval
--     * Slot: id
--     * Slot: subject
--     * Slot: approver
--     * Slot: decision
-- # Class: CodeGraphDocument_analyzers_used
--     * Slot: CodeGraphDocument_id Description: Autocreated FK slot
--     * Slot: analyzers_used
-- # Class: Requirement_affected_nodes
--     * Slot: Requirement_id Description: Autocreated FK slot
--     * Slot: affected_nodes_id
-- # Class: Agent_capabilities
--     * Slot: Agent_id Description: Autocreated FK slot
--     * Slot: capabilities
-- # Class: SoftwareTask_touched_nodes
--     * Slot: SoftwareTask_id Description: Autocreated FK slot
--     * Slot: touched_nodes_id

CREATE TABLE "CodeGraphDocument" (
	id INTEGER NOT NULL,
	schema_version TEXT NOT NULL,
	generated_at TEXT NOT NULL,
	target_id TEXT NOT NULL,
	PRIMARY KEY (id)
);
CREATE INDEX "ix_CodeGraphDocument_id" ON "CodeGraphDocument" (id);

CREATE TABLE "Project" (
	id TEXT NOT NULL,
	name TEXT NOT NULL,
	PRIMARY KEY (id)
);
CREATE INDEX "ix_Project_id" ON "Project" (id);

CREATE TABLE "Requirement" (
	id TEXT NOT NULL,
	description TEXT NOT NULL,
	PRIMARY KEY (id)
);
CREATE INDEX "ix_Requirement_id" ON "Requirement" (id);

CREATE TABLE "Agent" (
	id TEXT NOT NULL,
	name TEXT NOT NULL,
	PRIMARY KEY (id)
);
CREATE INDEX "ix_Agent_id" ON "Agent" (id);

CREATE TABLE "GraphNode" (
	id TEXT NOT NULL,
	label TEXT NOT NULL,
	kind VARCHAR(14) NOT NULL,
	parent_id TEXT,
	path TEXT,
	package_name TEXT,
	line INTEGER,
	source VARCHAR(20) NOT NULL,
	semantic_uri TEXT,
	"CodeGraphDocument_id" INTEGER,
	PRIMARY KEY (id),
	FOREIGN KEY("CodeGraphDocument_id") REFERENCES "CodeGraphDocument" (id)
);
CREATE INDEX "ix_GraphNode_id" ON "GraphNode" (id);

CREATE TABLE "GraphEdge" (
	id TEXT NOT NULL,
	"from" TEXT NOT NULL,
	"to" TEXT NOT NULL,
	relation VARCHAR(15) NOT NULL,
	layer VARCHAR(11) NOT NULL,
	source VARCHAR(20) NOT NULL,
	confidence VARCHAR(15) NOT NULL,
	circular BOOLEAN,
	rule_violation TEXT,
	"CodeGraphDocument_id" INTEGER,
	PRIMARY KEY (id),
	FOREIGN KEY("CodeGraphDocument_id") REFERENCES "CodeGraphDocument" (id)
);
CREATE INDEX "ix_GraphEdge_id" ON "GraphEdge" (id);

CREATE TABLE "SoftwareTask" (
	id TEXT NOT NULL,
	title TEXT NOT NULL,
	status VARCHAR(9) NOT NULL,
	assigned_agent TEXT,
	requirement TEXT,
	"CodeGraphDocument_id" INTEGER,
	PRIMARY KEY (id),
	FOREIGN KEY(assigned_agent) REFERENCES "Agent" (id),
	FOREIGN KEY(requirement) REFERENCES "Requirement" (id),
	FOREIGN KEY("CodeGraphDocument_id") REFERENCES "CodeGraphDocument" (id)
);
CREATE INDEX "ix_SoftwareTask_id" ON "SoftwareTask" (id);

CREATE TABLE "CodeGraphDocument_analyzers_used" (
	"CodeGraphDocument_id" INTEGER,
	analyzers_used VARCHAR(20),
	PRIMARY KEY ("CodeGraphDocument_id", analyzers_used),
	FOREIGN KEY("CodeGraphDocument_id") REFERENCES "CodeGraphDocument" (id)
);
CREATE INDEX "ix_CodeGraphDocument_analyzers_used_analyzers_used" ON "CodeGraphDocument_analyzers_used" (analyzers_used);
CREATE INDEX "ix_CodeGraphDocument_analyzers_used_CodeGraphDocument_id" ON "CodeGraphDocument_analyzers_used" ("CodeGraphDocument_id");

CREATE TABLE "Agent_capabilities" (
	"Agent_id" TEXT,
	capabilities TEXT,
	PRIMARY KEY ("Agent_id", capabilities),
	FOREIGN KEY("Agent_id") REFERENCES "Agent" (id)
);
CREATE INDEX "ix_Agent_capabilities_Agent_id" ON "Agent_capabilities" ("Agent_id");
CREATE INDEX "ix_Agent_capabilities_capabilities" ON "Agent_capabilities" (capabilities);

CREATE TABLE "VerificationResult" (
	id TEXT NOT NULL,
	task TEXT NOT NULL,
	passed BOOLEAN NOT NULL,
	evidence_uri TEXT NOT NULL,
	PRIMARY KEY (id),
	FOREIGN KEY(task) REFERENCES "SoftwareTask" (id)
);
CREATE INDEX "ix_VerificationResult_id" ON "VerificationResult" (id);

CREATE TABLE "Approval" (
	id TEXT NOT NULL,
	subject TEXT NOT NULL,
	approver TEXT NOT NULL,
	decision VARCHAR(13) NOT NULL,
	PRIMARY KEY (id),
	FOREIGN KEY(subject) REFERENCES "SoftwareTask" (id),
	FOREIGN KEY(approver) REFERENCES "Agent" (id)
);
CREATE INDEX "ix_Approval_id" ON "Approval" (id);

CREATE TABLE "Requirement_affected_nodes" (
	"Requirement_id" TEXT,
	affected_nodes_id TEXT,
	PRIMARY KEY ("Requirement_id", affected_nodes_id),
	FOREIGN KEY("Requirement_id") REFERENCES "Requirement" (id),
	FOREIGN KEY(affected_nodes_id) REFERENCES "GraphNode" (id)
);
CREATE INDEX "ix_Requirement_affected_nodes_affected_nodes_id" ON "Requirement_affected_nodes" (affected_nodes_id);
CREATE INDEX "ix_Requirement_affected_nodes_Requirement_id" ON "Requirement_affected_nodes" ("Requirement_id");

CREATE TABLE "SoftwareTask_touched_nodes" (
	"SoftwareTask_id" TEXT,
	touched_nodes_id TEXT,
	PRIMARY KEY ("SoftwareTask_id", touched_nodes_id),
	FOREIGN KEY("SoftwareTask_id") REFERENCES "SoftwareTask" (id),
	FOREIGN KEY(touched_nodes_id) REFERENCES "GraphNode" (id)
);
CREATE INDEX "ix_SoftwareTask_touched_nodes_touched_nodes_id" ON "SoftwareTask_touched_nodes" (touched_nodes_id);
CREATE INDEX "ix_SoftwareTask_touched_nodes_SoftwareTask_id" ON "SoftwareTask_touched_nodes" ("SoftwareTask_id");

