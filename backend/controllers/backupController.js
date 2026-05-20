const { getSession } = require('../config/db');

const escapeSingle = (value) => {
  if (value === null || value === undefined) return '';
  return String(value).replace(/'/g, "\\'");
};

const safeNumber = (value, fallback = 'null') => {
  if (value === null || value === undefined) return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

const getBackup = async (req, res) => {
  const session = getSession();

  try {
    // Fetch Infrastructure nodes/relationships and Worker login records
    const nodesResult = await session.run(`MATCH (n:Infrastructure) RETURN n`);
    const relsResult = await session.run(`MATCH (a:Infrastructure)-[r]->(b:Infrastructure) RETURN a.id AS source, b.id AS target, type(r) AS type, r AS rel`);
    const workersResult = await session.run(`MATCH (w:Worker) RETURN w`);

    let cypher = '';

    // Build MERGE statements for nodes
    for (const record of nodesResult.records) {
      const node = record.get('n');
      const props = node.properties || {};
      const id = escapeSingle(props.id || props.ID || props.identity || node.identity?.toString() || '');
      const name = escapeSingle(props.name || '');
      const type = escapeSingle(props.type || '');
      const lat = safeNumber(props.lat, 'null');
      const lon = safeNumber(props.long ?? props.lng ?? props.lon, 'null');
      const status = escapeSingle(props.status || 'Green');

      cypher += `MERGE (n:Infrastructure {id: '${id}'}) SET n.name = '${name}', n.type = '${type}', n.lat = ${lat}, n.long = ${lon}, n.status = '${status}';\n`;
    }

    // Build MERGE statements for relationships
    for (const record of relsResult.records) {
      const source = escapeSingle(record.get('source'));
      const target = escapeSingle(record.get('target'));
      const relType = record.get('type') || 'CONNECTED_TO';
      const rel = record.get('rel');
      const relProps = (rel && rel.properties) || {};
      const throughput = safeNumber(relProps.throughput, 100);

      cypher += `MATCH (a:Infrastructure {id: '${source}'}), (b:Infrastructure {id: '${target}'}) MERGE (a)-[r:${relType}]->(b) SET r.throughput = ${throughput};\n`;
    }

    // Build MERGE statements for Worker login credential store
    for (const record of workersResult.records) {
      const worker = record.get('w');
      const props = worker.properties || {};
      const id = escapeSingle(props.id || props.employeeId || worker.identity?.toString() || '');
      const employeeId = escapeSingle(props.employeeId || props.id || '');
      const name = escapeSingle(props.name || '');
      const email = escapeSingle(props.email || '');
      const specialization = escapeSingle(props.specialization || 'General');
      const passwordHash = escapeSingle(props.passwordHash || '');
      const qrId = escapeSingle(props.qrId || '');
      const role = escapeSingle(props.role || 'Utility Engineer');
      const isApproved = props.isApproved ? 'true' : 'false';
      const createdAt = safeNumber(props.createdAt, 'null');
      const approvedAt = safeNumber(props.approvedAt, 'null');

      cypher += `MERGE (w:Worker {id: '${id}'}) SET w.employeeId = '${employeeId}', w.name = '${name}', w.email = '${email}', w.specialization = '${specialization}', w.passwordHash = '${passwordHash}', w.qrId = '${qrId}', w.role = '${role}', w.isApproved = ${isApproved}, w.createdAt = ${createdAt}, w.approvedAt = ${approvedAt};\n`;
    }

    res.setHeader('Content-Type', 'text/plain');
    res.setHeader('Content-Disposition', 'attachment; filename="the-pulse-backup.cql"');
    res.send(cypher);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: error.message });
  } finally {
    await session.close();
  }
};

module.exports = {
  getBackup
};