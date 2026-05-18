const { getSession } = require('../config/db');

const now = () => new Date().toISOString();

const createAsset = async (req, res) => {
  const { id, name, type, lat, long, status = 'Green' } = req.body;
  const session = getSession();

  try {
    const result = await session.run(
      `MERGE (n:Infrastructure {id: coalesce($id, apoc.create.uuid())})
       SET n.name = $name,
           n.type = $type,
           n.lat = $lat,
           n.long = $long,
           n.status = $status,
           n.updatedAt = $now,
           n.createdAt = coalesce(n.createdAt, $now)
       RETURN n`,
      { id, name, type, lat: Number(lat), long: Number(long), status, now: now() }
    );

    const node = result.records[0].get('n').properties;
    res.json(node);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: error.message });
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
       SET n.name = coalesce($name, n.name),
           n.type = coalesce($type, n.type),
           n.lat = coalesce($lat, n.lat),
           n.long = coalesce($long, n.long),
           n.status = coalesce($status, n.status),
           n.updatedAt = $now
       RETURN n`,
      { id, name, type, lat: lat !== undefined ? Number(lat) : undefined, long: long !== undefined ? Number(long) : undefined, status, now: now() }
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

  try {
    await session.run(
      `MATCH (a:Infrastructure {id: $fromId})
       MATCH (b:Infrastructure {id: $toId})
       MERGE (a)-[r:CONNECTED_TO]->(b)
       SET r.throughput = $throughput, r.updatedAt = $now, r.createdAt = coalesce(r.createdAt, $now)
       RETURN r`,
      { fromId, toId, throughput: Number(throughput), now: now() }
    );

    res.json({ message: 'Connection upserted' });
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

const pathfind = async (req, res) => {
  const { fromId, toId, maxDepth = 6 } = req.body;
  const session = getSession();

  try {
    const result = await session.run(
      `MATCH (s:Infrastructure {id: $fromId}), (t:Infrastructure {id: $toId})
       MATCH p=(s)-[:CONNECTED_TO*1..$maxDepth]->(t)
       WITH p, reduce(cost = 0, r IN relationships(p) | cost + (100 - coalesce(r.throughput,50))) AS total
       RETURN p, total
       ORDER BY total ASC
       LIMIT 1`,
      { fromId, toId, maxDepth: Number(maxDepth) }
    );

    if (result.records.length === 0) return res.status(404).json({ message: 'No path found' });

    const rec = result.records[0];
    const path = rec.get('p');
    const total = rec.get('total');

    const nodes = path.nodes.map((n) => n.properties);
    const rels = path.relationships.map((r) => ({ id: r.identity.toString(), type: r.type, properties: r.properties, start: r.start.toString(), end: r.end.toString() }));

    res.json({ nodes, rels, total });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: error.message });
  } finally {
    await session.close();
  }
};

const exportGraph = async (req, res) => {
  const session = getSession();

  try {
    const nodesResult = await session.run(`MATCH (n:Infrastructure) RETURN n`);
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
    await session.run(`MATCH (n:Infrastructure {id: $id}) SET n.status = $status, n.updatedAt = $now`, { id, status, now: now() });

    let affected = [];
    if (cascade) {
      const dep = await session.run(`MATCH (n:Infrastructure {id:$id})-[:FEEDS|:DEPENDS_on*1..]->(d:Infrastructure) WITH DISTINCT d SET d.status = $status, d.updatedAt = $now RETURN d`, { id, status, now: now() });
      affected = dep.records.map(r => r.get('d').properties);
    }

    const main = await session.run(`MATCH (n:Infrastructure {id:$id}) RETURN n`, { id });
    const mainProps = main.records[0].get('n').properties;

    res.json({ main: mainProps, cascaded: affected });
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
    const nodesResult = await session.run(`MATCH (n:Infrastructure) RETURN n`);
    const relsResult = await session.run(
      `MATCH (a:Infrastructure)-[r:CONNECTED_TO|FEEDS|DEPENDS_on]->(b:Infrastructure) RETURN a.id as fromId, b.id as toId, type(r) as relType, r as rel`
    );
    const nodes = nodesResult.records.map((record) => {
      const n = record.get('n').properties;
      return {id: n.id, name: n.name, type: n.type, lat: Number(n.lat), long: Number(n.long), status: n.status || 'Green'};
    });
    const links = relsResult.records.map((record) => ({
      source: record.get('fromId'),
      target: record.get('toId'),
      type: record.get('relType'),
      throughput: record.get('rel').properties.throughput || 100
    }));
    res.json({nodes, links});
  } catch (error) {
    console.error(error);
    res.status(500).json({message: error.message});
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
      await session.run(`MATCH (n:Infrastructure {id: $id})-[:FEEDS|:DEPENDS_on*1..5]->(d:Infrastructure) WITH DISTINCT d SET d.status = 'Red', d.updatedAt = $now`, {id, now: now()});
    }
    const nodesResult = await session.run(`MATCH (n:Infrastructure) RETURN n`);
    const relsResult = await session.run(`MATCH (a:Infrastructure)-[r:CONNECTED_TO|FEEDS|DEPENDS_on]->(b:Infrastructure) RETURN a.id as fromId, b.id as toId, type(r) as relType, r as rel`);
    const nodes = nodesResult.records.map((record) => {const n = record.get('n').properties; return {id: n.id, name: n.name, type: n.type, lat: Number(n.lat), long: Number(n.long), status: n.status || 'Green'};});
    const links = relsResult.records.map((record) => ({source: record.get('fromId'), target: record.get('toId'), type: record.get('relType'), throughput: record.get('rel').properties.throughput || 100}));
    res.json({nodes, links});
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
  pathfind,
  exportGraph,
  setStatus,
  getGraph,
  stressTest
};
