// Seed script for "The Pulse" survivability map - Iligan City mock data
// Creates Infrastructure nodes and FEEDS / DEPENDS_on / CONNECTED_TO relationships

MERGE (s:Infrastructure {id: 'SUB-001'})
SET s.name = 'Iligan Substation A', s.type = 'Substation', s.lat = 8.2280, s.long = 124.2450, s.status = 'Green'

MERGE (p:Infrastructure {id: 'PUMP-001'})
SET p.name = 'Pumping Station 1', p.type = 'Pumping Station', p.lat = 8.2370, p.long = 124.2340, p.status = 'Green'

MERGE (h:Infrastructure {id: 'HOSP-001'})
SET h.name = 'Iligan City Hospital', h.type = 'Hospital', h.lat = 8.2287, h.long = 124.2415, h.status = 'Green'

MERGE (b:Infrastructure {id: 'BRGY-OSM'})
SET b.name = 'Barangay Poblacion', b.type = 'Barangay', b.lat = 8.2380, b.long = 124.2460, b.status = 'Green'

MERGE (br:Infrastructure {id: 'BRG-001'})
SET br.name = 'San Roque Bridge', br.type = 'Bridge', br.lat = 8.2315, br.long = 124.2480, br.status = 'Green'

// Functional relationships
MERGE (s)-[:FEEDS]->(p)
MERGE (s)-[:FEEDS]->(h)
MERGE (p)-[:FEEDS]->(b)
MERGE (br)-[:CONNECTED_TO {throughput: 85}]->(b)
MERGE (b)-[:DEPENDS_on]->(h)

// Roads (bidirectional CONNECTED_TO) with throughput weight (0-100)
MERGE (s)-[r1:CONNECTED_TO]->(br) SET r1.throughput = 90
MERGE (br)-[r1b:CONNECTED_TO]->(s) SET r1b.throughput = 90

MERGE (br)-[r2:CONNECTED_TO]->(h) SET r2.throughput = 70
MERGE (h)-[r2b:CONNECTED_TO]->(br) SET r2b.throughput = 70

MERGE (p)-[r3:CONNECTED_TO]->(br) SET r3.throughput = 65
MERGE (br)-[r3b:CONNECTED_TO]->(p) SET r3b.throughput = 65

MERGE (p)-[r4:CONNECTED_TO]->(b) SET r4.throughput = 75
MERGE (b)-[r4b:CONNECTED_TO]->(p) SET r4b.throughput = 75

RETURN 'seeded' as status;
