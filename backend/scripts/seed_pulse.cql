// ============================================================================
// THE PULSE: ILIGAN CITY ELECTRICITY DISTRIBUTION GRID TWIN
// ============================================================================

DROP CONSTRAINT intersection_id_unique IF EXISTS;
DROP CONSTRAINT infrastructure_id_unique IF EXISTS;
DROP CONSTRAINT worker_id_unique IF EXISTS;

MATCH (n) DETACH DELETE n;

// --- 1. MUNICIPAL ROLES & SYSTEM AUTHENTICATION INITIALIZATION ---
MERGE (admin:Worker {id: 'W_ADMIN_001'})
SET admin.name = 'City Operations Director',
	admin.email = 'admin@pulse.gov.ph',
	admin.passwordHash = 'admin2026',
	admin.qrId = 'QR_ADMIN_2026',
	admin.role = 'Admin',
	admin.isApproved = true

MERGE (engineer:Worker {id: 'W_ENG_001'})
SET engineer.name = 'CPDO Grid Engineer',
	engineer.email = 'engineer@pulse.gov.ph',
	engineer.passwordHash = 'engineer2026',
	engineer.qrId = 'QR_ENG_2026',
	engineer.role = 'Utility Engineer',
	engineer.isApproved = true;


// --- 2. THE ELECTRICAL INFRASTRUCTURE NODES ---

// [GENERATION]
CREATE (gen:Infrastructure {
	id: 'GEN-AGUS7',
	name: 'Agus VII Hydroelectric Plant',
	type: 'Generation',
	lat: 8.193117763907122,
	long: 124.19178036550893,
	status: 'Green'
});

// [SUBSTATIONS]
CREATE (subPalao:Infrastructure {
	id: 'SUB-PALAO',
	name: 'Pala-o Central Substation',
	type: 'Substation',
	lat: 8.22907186317103,
	long: 124.24592337590245,
	status: 'Green'
});

CREATE (subKiwalan:Infrastructure {
	id: 'SUB-KIWALAN',
	name: 'Kiwalan Industrial Substation',
	type: 'Substation',
	lat: 8.277199769091492,
	long: 124.26858328626115,
	status: 'Green'
});

CREATE (subTubod:Infrastructure {
	id: 'SUB-TUBOD',
	name: 'Tubod Substation',
	type: 'Substation',
	lat: 8.216016792404368,
	long: 124.23905627714049,
	status: 'Green'
});

// [TRANSFORMERS]
CREATE (trfPoblacion:Infrastructure {
	id: 'TRF-POBLACION',
	name: 'Poblacion Commercial Transformer Cluster',
	type: 'Transformer',
	lat: 8.228625077730435,
	long: 124.24055147872869,
	status: 'Green'
});

CREATE (trfHinaplanon:Infrastructure {
	id: 'TRF-HINAPLANON',
	name: 'Hinaplanon Residential Transformer',
	type: 'Transformer',
	lat: 8.244737767986809,
	long: 124.25550695659543,
	status: 'Green'
});

// [CONSUMER GRIDS / END POINTS]
CREATE (gridMsuiit:Infrastructure {
	id: 'GRID-MSUIIT',
	name: 'MSU-IIT Dedicated Campus Grid',
	type: 'Consumer Grid',
	lat: 8.23980283721035,
	long: 124.2448229414599,
	status: 'Green'
});

CREATE (gridGtlmh:Infrastructure {
	id: 'GRID-GTLMH',
	name: 'GTLM Memorial Hospital Emergency Grid',
	type: 'Consumer Grid',
	lat: 8.225994965822128,
	long: 124.2544774478643,
	status: 'Green'
});


// --- 3. ONE-DIRECTIONAL DOWNSTREAM POWER RELATIONSHIPS ---

// Generation (Agus VII) feeds main Substations
MATCH (a:Infrastructure {id: 'GEN-AGUS7'}), (b:Infrastructure {id: 'SUB-PALAO'}) MERGE (a)-[:CONNECTED_TO {throughput: 100}]->(b);
MATCH (a:Infrastructure {id: 'GEN-AGUS7'}), (b:Infrastructure {id: 'SUB-KIWALAN'}) MERGE (a)-[:CONNECTED_TO {throughput: 100}]->(b);
MATCH (a:Infrastructure {id: 'GEN-AGUS7'}), (b:Infrastructure {id: 'SUB-TUBOD'}) MERGE (a)-[:CONNECTED_TO {throughput: 100}]->(b);

// Substations feed Transformers and Grids
MATCH (a:Infrastructure {id: 'SUB-PALAO'}), (b:Infrastructure {id: 'TRF-POBLACION'}) MERGE (a)-[:CONNECTED_TO {throughput: 100}]->(b);
MATCH (a:Infrastructure {id: 'SUB-PALAO'}), (b:Infrastructure {id: 'TRF-HINAPLANON'}) MERGE (a)-[:CONNECTED_TO {throughput: 100}]->(b);
MATCH (a:Infrastructure {id: 'SUB-TUBOD'}), (b:Infrastructure {id: 'GRID-GTLMH'}) MERGE (a)-[:CONNECTED_TO {throughput: 100}]->(b);

// Transformers feed Consumer Grids
MATCH (a:Infrastructure {id: 'TRF-HINAPLANON'}), (b:Infrastructure {id: 'GRID-MSUIIT'}) MERGE (a)-[:CONNECTED_TO {throughput: 100}]->(b);

RETURN 'iligan city distribution grid seeded with new coordinates' AS status;