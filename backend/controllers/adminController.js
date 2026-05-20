const { getSession } = require('../config/db');

const getPendingEngineers = async (req, res) => {
  const session = getSession();

  try {
    const result = await session.run(
      `MATCH (w:Worker)
       WHERE w.role = 'Utility Engineer'
         AND coalesce(w.isApproved, false) = false
       RETURN w
       ORDER BY coalesce(w.createdAt, 0) ASC`
    );

    const pendingEngineers = result.records.map((record) => {
      const worker = record.get('w').properties;
      return {
        id: worker.id || worker.employeeId,
        employeeId: worker.employeeId || worker.id,
        name: worker.name || 'Unknown Engineer',
        specialization: worker.specialization || 'General',
        email: worker.email || ''
      };
    });

    return res.json({ pendingEngineers });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: error.message });
  } finally {
    await session.close();
  }
};

const approveEngineer = async (req, res) => {
  const { id } = req.params;

  if (!id) {
    return res.status(400).json({ message: 'Engineer id is required' });
  }

  const session = getSession();

  try {
    const result = await session.run(
      `MATCH (w:Worker)
       WHERE (w.role = 'Utility Engineer')
         AND (coalesce(w.id, w.employeeId, '') = $id OR coalesce(w.employeeId, w.id, '') = $id)
       SET w.isApproved = true,
           w.approvedAt = timestamp()
       RETURN w
       LIMIT 1`,
      { id: String(id).trim() }
    );

    if (result.records.length === 0) {
      return res.status(404).json({ message: 'Engineer not found' });
    }

    const worker = result.records[0].get('w').properties;

    return res.json({
      message: 'Engineer approved successfully',
      worker: {
        id: worker.id || worker.employeeId,
        employeeId: worker.employeeId || worker.id,
        name: worker.name,
        role: worker.role,
        isApproved: worker.isApproved
      }
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: error.message });
  } finally {
    await session.close();
  }
};

module.exports = {
  getPendingEngineers,
  approveEngineer
};