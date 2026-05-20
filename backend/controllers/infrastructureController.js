const { getSession } = require('../config/db');

const now = () => new Date().toISOString();

const normalizeThroughput = (value, fallback = 100) => {
  const numericValue = Number(value);
  return Number.isFinite(numericValue) ? numericValue : fallback;
};

const ELECTRICAL_FEED_PLAN = {
  Generation: { upstream: [], downstream: ['Substation'] },
  Substation: { upstream: ['Generation'], downstream: ['Transformer'] },
  Transformer: { upstream: ['Substation'], downstream: ['Consumer Grid'] },
  'Consumer Grid': { upstream: ['Transformer'], downstream: [] }
};

const serializeInfrastructureNode = (node) => {
  if (!node?.properties?.id) {
    return null;
  }

  const { id, name, type, lat, long, status } = node.properties;

  return {
    id: String(id),
    name,
    type,
    lat: Number(lat),
    long: Number(long),
    status: status || 'Green'
  };
};

const getRelationshipId = (relationship) => {
  if (!relationship) {
    return null;
  }

  if (typeof relationship.elementId === 'string' && relationship.elementId) {
    return relationship.elementId;
  }

  if (relationship.identity && typeof relationship.identity.toString === 'function') {
    return relationship.identity.toString();
  }

  return null;
};

const serializeRelationship = (relationship, sourceNode, targetNode) => {
  const sourceId = sourceNode?.properties?.id;
  const targetId = targetNode?.properties?.id;

  if (!relationship || !sourceId || !targetId) {
    return null;
  }

  return {
    id: getRelationshipId(relationship) || `${String(sourceId)}::${String(targetId)}::${relationship.type}`,
    source: String(sourceId),
    target: String(targetId),
    type: relationship.type,
    throughput: normalizeThroughput(relationship.properties?.throughput, 100)
  };
};

const buildGraphPayload = (records) => {
  const nodesMap = new Map();
  const relationshipsMap = new Map();

  for (const record of records) {
    const sourceNode = record.get('n');
    const targetNode = record.get('m');
    const relationship = record.get('r');

    const serializedSource = serializeInfrastructureNode(sourceNode);
    if (serializedSource) {
      nodesMap.set(serializedSource.id, serializedSource);
    }

    const serializedTarget = serializeInfrastructureNode(targetNode);
    if (serializedTarget) {
      nodesMap.set(serializedTarget.id, serializedTarget);
    }

    const serializedRelationship = serializeRelationship(relationship, sourceNode, targetNode);
    if (serializedRelationship) {
      relationshipsMap.set(serializedRelationship.id, serializedRelationship);
    }
  }

  const nodes = Array.from(nodesMap.values());
  const relationships = Array.from(relationshipsMap.values());

  return {
    nodes,
    relationships,
    links: relationships
  };
};

const createAsset = async (req, res) => {
  const { id, name, type, lat, long, status } = req.body;

  if (!id || !name || !type || lat === undefined || lat === null || long === undefined || long === null) {
    return res.status(400).json({ success: false, message: "Missing required fields." });
  }

  const feedPlan = ELECTRICAL_FEED_PLAN[type];

  if (!feedPlan) {
    return res.status(400).json({ success: false, message: 'Unsupported electrical grid classification.' });
  }

  const session = getSession();
  try {
    const query = `
      MERGE (n:Infrastructure {id: $id})
      SET n.name = $name,
          n.type = $type,
          n.lat = toFloat($lat),
          n.long = toFloat($long),
          n.status = $status,
          n.updatedAt = $now,
          n.createdAt = coalesce(n.createdAt, $now)
      RETURN n
    `;

    await session.run(query, {
      id,
      name,
      type,
      lat: parseFloat(lat),
      long: parseFloat(long),
      status: status || 'Green',
      now: now()
    });

    // Attach to nearest upstream type (e.g., Generation -> Substation: Generation is upstream for Substation)
    if (Array.isArray(feedPlan.upstream) && feedPlan.upstream.length > 0) {
      await session.run(
        `MATCH (n:Infrastructure {id: $id})
         OPTIONAL MATCH (up:Infrastructure)
         WHERE up.id <> n.id AND up.type IN $upTypes
         WITH n, up,
              CASE WHEN up IS NULL THEN null ELSE point.distance(point({latitude: n.lat, longitude: n.long}), point({latitude: up.lat, longitude: up.long})) END AS dist
         ORDER BY dist ASC
         LIMIT 1
         WITH n, up
         WHERE up IS NOT NULL
        MERGE (up)-[r:CONNECTED_TO]->(n)
         SET r.throughput = coalesce(r.throughput, 100), r.updatedAt = $now, r.createdAt = coalesce(r.createdAt, $now)
         RETURN up`,
        { id, upTypes: feedPlan.upstream, now: now() }
      );
    }

    // Attach to nearest downstream type (e.g., Substation -> Transformer)
    if (Array.isArray(feedPlan.downstream) && feedPlan.downstream.length > 0) {
      await session.run(
        `MATCH (n:Infrastructure {id: $id})
         OPTIONAL MATCH (down:Infrastructure)
         WHERE down.id <> n.id AND down.type IN $downTypes
         WITH n, down,
              CASE WHEN down IS NULL THEN null ELSE point.distance(point({latitude: n.lat, longitude: n.long}), point({latitude: down.lat, longitude: down.long})) END AS dist
         ORDER BY dist ASC
         LIMIT 1
         WITH n, down
         WHERE down IS NOT NULL
         MERGE (n)-[r:CONNECTED_TO]->(down)
         SET r.throughput = coalesce(r.throughput, 100), r.updatedAt = $now, r.createdAt = coalesce(r.createdAt, $now)
         RETURN down`,
        { id, downTypes: feedPlan.downstream, now: now() }
      );
    }
    
    res.status(201).json({
      success: true,
      message: "Node successfully registered in the Iligan City grid system."
    });

  } catch (error) {
    console.error("Critical Neo4j Execution Failure:", error);
    res.status(500).json({ success: false, message: "Database transaction failed.", error: error.message });
  } finally {
    await session.close();
  }
};

const updateAsset = async (req, res) => {
  const { id } = req.params;
  const { name, type, lat, long, status } = req.body;
  const session = getSession();

  try {
    const result = await session.run(
      `MATCH (n:Infrastructure {id: $id})
       SET n += $properties,
           n.updatedAt = $now
       RETURN n`,
      {
        id,
        properties: {
          ...(name !== undefined ? { name } : {}),
          ...(type !== undefined ? { type } : {}),
          ...(lat !== undefined ? { lat: Number(lat) } : {}),
          ...(long !== undefined ? { long: Number(long) } : {}),
          ...(status !== undefined ? { status } : {})
        },
        now: now()
      }
    );

    if (result.records.length === 0) return res.status(404).json({ message: 'Asset not found' });
    res.json(result.records[0].get('n').properties);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: error.message });
  } finally {
    await session.close();
  }
};

const deleteAsset = async (req, res) => {
  const { id } = req.params;
  const session = getSession();

  try {
    await session.run(
      `MATCH (n:Infrastructure {id: $id})
       DETACH DELETE n`,
      { id }
    );

    res.json({ message: 'Deleted' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: error.message });
  } finally {
    await session.close();
  }
};

const upsertConnection = async (req, res) => {
  const { fromId, toId, throughput = 100 } = req.body;
  const session = getSession();
  const normalizedThroughput = normalizeThroughput(throughput, 100);

  try {
    if (fromId && toId) {
      await session.run(
        `MATCH (a:Infrastructure {id: $fromId})
         MATCH (b:Infrastructure {id: $toId})
         MERGE (a)-[r:CONNECTED_TO]->(b)
         SET r.throughput = $throughput, r.updatedAt = $now, r.createdAt = coalesce(r.createdAt, $now)
         RETURN r`,
        { fromId, toId, throughput: normalizedThroughput, now: now() }
      );

      res.json({ message: 'Connection upserted', throughput: normalizedThroughput });
      return;
    }

    const result = await session.run(
      `MATCH ()-[r:CONNECTED_TO|FEEDS|DEPENDS_on]->()
       SET r.throughput = $throughput, r.updatedAt = $now
       RETURN count(r) AS updatedCount`,
      { throughput: normalizedThroughput, now: now() }
    );

    const updatedCount = result.records[0]?.get('updatedCount');
    res.json({
      message: 'Throughput updated',
      throughput: normalizedThroughput,
      updatedCount: updatedCount && typeof updatedCount.toNumber === 'function' ? updatedCount.toNumber() : Number(updatedCount || 0)
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: error.message });
  } finally {
    await session.close();
  }
};

const dependencySearch = async (req, res) => {
  const { id } = req.params;
  const session = getSession();

  try {
    const result = await session.run(
      `MATCH (n:Infrastructure {id: $id})
       OPTIONAL MATCH (n)-[:FEEDS|:DEPENDS_on*1..]->(d:Infrastructure)
       RETURN DISTINCT d`,
      { id }
    );

    const nodes = result.records.filter(r => r.get('d')).map(r => r.get('d').properties);
    res.json(nodes);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: error.message });
  } finally {
    await session.close();
  }
};

const getGridImpact = async (req, res) => {
  const { nodeId } = req.params;

  if (!nodeId) {
    return res.status(400).json({ message: 'nodeId is required' });
  }

  const session = getSession();

  try {
    const result = await session.run(
      `MATCH (source:Infrastructure {id: $nodeId})
       OPTIONAL MATCH (source)-[:CONNECTED_TO*1..5]->(dependent:Infrastructure)
       WITH source, collect(DISTINCT dependent) AS dependents
       RETURN source.id AS sourceNodeId,
              source.name AS sourceNodeName,
              [dependent IN dependents WHERE dependent IS NOT NULL | dependent.id] AS affectedNodeIds,
              [dependent IN dependents WHERE dependent IS NOT NULL | dependent.name] AS affectedNodeNames`,
      { nodeId }
    );

    if (result.records.length === 0) {
      return res.status(404).json({ message: 'Source grid node not found' });
    }

    const record = result.records[0];
    const affectedNodeIds = record.get('affectedNodeIds') || [];
    const affectedNodeNames = record.get('affectedNodeNames') || [];

    res.json({
      sourceNodeId: record.get('sourceNodeId'),
      sourceNodeName: record.get('sourceNodeName'),
      affectedNodeIds,
      affectedNodeNames,
      totalInterruptedGrids: affectedNodeIds.length
    });
  } catch (error) {
    console.error('Grid impact trace error:', error);
    res.status(500).json({ message: error.message || 'Unable to trace cascading blackout impact' });
  } finally {
    await session.close();
  }
};

const pathfind = async (req, res) => {
  const { fromId, toId, maxDepth = 6 } = req.body;
  const session = getSession();

  try {
    // Validate input parameters
    if (!fromId || !toId) {
      return res.status(400).json({ 
        path: [], 
        sequence: [], 
        hops: 0,
        error: 'fromId and toId are required' 
      });
    }

    if (fromId === toId) {
      return res.status(400).json({ 
        path: [], 
        sequence: [], 
        hops: 0,
        error: 'Start and end nodes must be different' 
      });
    }

    const result = await session.run(
      `MATCH (s:Infrastructure {id: $fromId}), (t:Infrastructure {id: $toId})
       MATCH p = shortestPath((s)-[:CONNECTED_TO*1..12]-(t))
       RETURN nodes(p) AS pathNodes, relationships(p) AS pathRels
       LIMIT 1`,
      { fromId, toId }
    );

    // Handle no path found case
    if (result.records.length === 0) {
      return res.status(200).json({ 
        path: [], 
        sequence: [], 
        hops: 0,
        message: 'No path found between nodes' 
      });
    }

    // Extract path nodes and relationships from the result
    const record = result.records[0];
    const pathNodes = record.get('pathNodes') || [];
    const pathRels = record.get('pathRels') || [];

    // Parse node properties into coordinate path
    const coordinatePath = pathNodes.map((node) => ({
      id: node.properties.id,
      name: node.properties.name,
      type: node.properties.type || 'Unknown',
      lat: Number(node.properties.lat) || 0,
      long: Number(node.properties.long) || 0,
      status: node.properties.status || 'Green'
    }));

    // Parse relationship properties
    const relationshipPath = pathRels.map((rel) => ({
      id: rel.identity.toString(),
      type: rel.type,
      properties: rel.properties || {},
      start: rel.start.toString(),
      end: rel.end.toString()
    }));

    // Build sequence of node IDs
    const sequence = coordinatePath.map((node) => node.id);
    const hops = Math.max(0, sequence.length - 1);

    // Return comprehensive path data
    res.status(200).json({ 
      path: coordinatePath,
      sequence,
      rels: relationshipPath,
      hops,
      message: `Path found with ${hops} hops`
    });
  } catch (error) {
    console.error('Pathfind error:', error);
    res.status(500).json({ 
      path: [],
      sequence: [],
      hops: 0,
      error: error.message || 'Internal server error during pathfinding'
    });
  } finally {
    await session.close();
  }
};

const exportGraph = async (req, res) => {
  const session = getSession();

  try {
    const nodesResult = await session.run(`MATCH (n:Infrastructure)
      OPTIONAL MATCH (n)-[r:CONNECTED_TO]->(m:Infrastructure)
      RETURN n, r, m`);
    const relsResult = await session.run(`MATCH (a:Infrastructure)-[r]->(b:Infrastructure) RETURN a.id as fromId, b.id as toId, type(r) as type, r as rel`);

    const nodes = nodesResult.records.map(r => r.get('n').properties);
    const rels = relsResult.records.map(r => ({ fromId: r.get('fromId'), toId: r.get('toId'), type: r.get('type'), properties: r.get('rel').properties }));

    res.setHeader('Content-disposition', 'attachment; filename=network.json');
    res.json({ nodes, rels });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: error.message });
  } finally {
    await session.close();
  }
};

const setStatus = async (req, res) => {
  const { id } = req.params;
  const { status = 'Red', cascade = true } = req.body;
  const session = getSession();

  try {
    const targetResult = await session.run(
      `MATCH (n:Infrastructure {id: $id})
       SET n.status = $status,
           n.updatedAt = $now
       RETURN n`,
      { id, status, now: now() }
    );

    if (targetResult.records.length === 0) {
      return res.status(404).json({ message: 'Asset not found' });
    }

    let affectedIds = [];
    if (cascade && status === 'Red') {
      const dep = await session.run(
        `MATCH (source:Infrastructure {id: $id})
         OPTIONAL MATCH (source)-[:CONNECTED_TO*1..5]->(dependent:Infrastructure)
         WHERE dependent IS NOT NULL
           AND dependent.type IN ['Transformer', 'Consumer Grid']
         SET dependent.status = 'Red',
             dependent.updatedAt = $now
         RETURN collect(DISTINCT dependent.id) AS affectedIds`,
        { id, now: now() }
      );
      affectedIds = dep.records[0]?.get('affectedIds') || [];
    }

    res.json({
      main: targetResult.records[0].get('n').properties,
      affectedIds
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: error.message });
  } finally {
    await session.close();
  }
};

const getGraph = async (req, res) => {
  const session = getSession();
  try {
    const graphResult = await session.run(`MATCH (n:Infrastructure)
      OPTIONAL MATCH (n)-[r:CONNECTED_TO]->(m:Infrastructure)
      RETURN n, r, m`);

    res.json({ success: true, ...buildGraphPayload(graphResult.records) });
  } catch (error) {
    console.error(error);
    res.status(500).json({message: error.message});
  } finally {
    await session.close();
  }
};

const simulateMaintenance = async (req, res) => {
  const nodeId = req.body?.nodeId || req.body?.id;

  if (!nodeId) {
    return res.status(400).json({ success: false, message: 'Node ID is required.' });
  }

  const normalizedNodeId = String(nodeId).trim().toUpperCase();
  const session = getSession();

  try {
    const query = `
      // 1. Match the targeted power source using an uppercase ID check
      MATCH (source:Infrastructure)
      WHERE UPPER(source.id) = UPPER($nodeId)
      SET source.status = "Red"

      WITH source
      // 2. Trace all paths moving strictly downstream along outbound directional arrows
      OPTIONAL MATCH (source)-[:CONNECTED_TO*1..5]->(dependent:Infrastructure)
      WHERE dependent IS NOT NULL
      SET dependent.status = "Red"

      // 3. Return a clean payload of all newly compromised node IDs
      RETURN source.id as rootOfflineId, collect(distinct dependent.id) as cascadedOfflineIds;
    `;

    const result = await session.run(query, { nodeId: normalizedNodeId });

    if (result.records.length === 0) {
      return res.status(404).json({ success: false, message: 'Target infrastructure node not found in grid twin database.' });
    }

    res.status(200).json({
      success: true,
      message: 'Cascading grid blackout simulation completed successfully.',
      data: {
        rootOffline: result.records[0].get('rootOfflineId'),
        cascadedOffline: result.records[0].get('cascadedOfflineIds')
      }
    });
  } catch (error) {
    console.error('Simulation Execution Error:', error);
    res.status(500).json({ success: false, error: error.message });
  } finally {
    await session.close();
  }
};

const resetInfrastructure = async (req, res) => {
  const session = getSession();

  try {
    const resetResult = await session.run(
      `MATCH (n:Infrastructure)
       SET n.status = "Green",
           n.updatedAt = $now
       RETURN count(n) AS updatedCount`,
      { now: now() }
    );

    const updatedCountRaw = resetResult.records[0]?.get('updatedCount');
    const updatedCount = updatedCountRaw && typeof updatedCountRaw.toNumber === 'function'
      ? updatedCountRaw.toNumber()
      : Number(updatedCountRaw || 0);

    const graphResult = await session.run(`MATCH (n:Infrastructure)
      OPTIONAL MATCH (n)-[r:CONNECTED_TO]->(m:Infrastructure)
      RETURN n, r, m`);

    res.json({
      success: true,
      updatedCount,
      ...buildGraphPayload(graphResult.records)
    });
  } catch (error) {
    console.error('Infrastructure reset error:', error);
    res.status(500).json({ message: error.message || 'Unable to reset infrastructure statuses' });
  } finally {
    await session.close();
  }
};

const stressTest = async (req, res) => {
  const {id, action} = req.body;
  if (!id || !action) return res.status(400).json({message: 'id and action required'});
  const session = getSession();
  try {
    const targetStatus = action === 'kill' ? 'Red' : 'Green';
    await session.run(`MATCH (n:Infrastructure {id: $id}) SET n.status = $status, n.updatedAt = $now`, {id, status: targetStatus, now: now()});
    if (action === 'kill') {
      await session.run(
        `MATCH (source:Infrastructure {id: $id})
         OPTIONAL MATCH (source)-[:CONNECTED_TO*1..5]->(dependent:Infrastructure)
         WHERE dependent IS NOT NULL
           AND dependent.type IN ['Transformer', 'Consumer Grid']
         SET dependent.status = 'Red',
             dependent.updatedAt = $now`,
        {id, now: now()}
      );
    }
    const graphResult = await session.run(`MATCH (n:Infrastructure)
      OPTIONAL MATCH (n)-[r:CONNECTED_TO|FEEDS|DEPENDS_on]->(m:Infrastructure)
      RETURN n, r, m`);

    res.json({ success: true, ...buildGraphPayload(graphResult.records) });
  } catch (error) {
    console.error(error);
    res.status(500).json({message: error.message});
  } finally {
    await session.close();
  }
};

module.exports = {
  createAsset,
  updateAsset,
  deleteAsset,
  upsertConnection,
  dependencySearch,
  getGridImpact,
  pathfind,
  exportGraph,
  setStatus,
  getGraph,
  stressTest,
  simulateMaintenance,
  resetInfrastructure
};
