const { getSession } = require('../config/db');
const crypto = require('crypto');

const generateQrId = () => {
  return `QR_ENG_${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
};

const hashPassword = (password) => crypto.createHash('sha256').update(password).digest('hex');

const qrLogin = async (req, res) => {
  const { qrId } = req.body;

  if (!qrId) {
    return res.status(400).json({ message: 'qrId is required' });
  }

  const session = getSession();

  try {
    const result = await session.run(
      `MATCH (w:Worker {qrId: $qrId})
       WITH w, (w.role = 'Utility Engineer' AND coalesce(w.isApproved, false) = false) AS pendingApproval
       RETURN w, pendingApproval
       LIMIT 1`,
      { qrId }
    );

    if (result.records.length === 0) {
      return res.status(401).json({ message: 'QR ID not recognized' });
    }

    const pendingApproval = result.records[0].get('pendingApproval');

    if (pendingApproval) {
      return res.status(403).json({
        authenticated: false,
        message: 'Your engineer account is pending approval by a CDRRMO Admin.'
      });
    }

    const worker = result.records[0].get('w').properties;

    return res.json({
      name: worker.name,
      role: worker.role,
      isAuthenticated: true
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: error.message });
  } finally {
    await session.close();
  }
};

const passwordLogin = async (req, res) => {
  const { identifier, password } = req.body;

  if (!identifier || !password) {
    return res.status(400).json({ message: 'identifier and password are required' });
  }

  const session = getSession();

  try {
    const result = await session.run(
      `MATCH (w:Worker)
       WHERE (toLower(coalesce(w.email, '')) = toLower($identifier)
          OR coalesce(w.id, w.employeeId, '') = $identifier)
         AND (w.passwordHash = $passwordHash OR w.passwordHash = $password)
       WITH w, (w.role = 'Utility Engineer' AND coalesce(w.isApproved, false) = false) AS pendingApproval
       RETURN w, pendingApproval
       LIMIT 1`,
      {
        identifier: String(identifier).trim(),
        passwordHash: hashPassword(password),
        password: String(password)
      }
    );

    if (result.records.length === 0) {
      return res.status(401).json({ message: 'Credentials not recognized' });
    }

    const pendingApproval = result.records[0].get('pendingApproval');

    if (pendingApproval) {
      return res.status(403).json({
        authenticated: false,
        message: 'Your engineer account is pending approval by a CDRRMO Admin.'
      });
    }

    const worker = result.records[0].get('w').properties;

    return res.json({
      name: worker.name,
      role: worker.role,
      isAuthenticated: true,
      authMethod: 'password'
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: error.message });
  } finally {
    await session.close();
  }
};

const registerEngineer = async (req, res) => {
  const { name, email, employeeId, password } = req.body;
  const specialization = 'General';

  // Validate input
  if (!name || !email || !employeeId || !password) {
    return res.status(400).json({ message: 'All fields are required' });
  }

  const session = getSession();

  try {
    // Check if employee ID already exists
    const checkResult = await session.run(
      `MATCH (w:Worker)
       WHERE coalesce(w.id, w.employeeId, '') = $employeeId
          OR toLower(coalesce(w.email, '')) = toLower($email)
       RETURN w
       LIMIT 1`,
      { employeeId: String(employeeId).trim(), email: String(email).trim() }
    );

    if (checkResult.records.length > 0) {
      return res.status(409).json({ message: 'Employee ID already registered' });
    }

    const qrId = generateQrId();
    const passwordHash = hashPassword(password);

    const result = await session.run(
      `CREATE (w:Worker {
        id: $employeeId,
        employeeId: $employeeId,
        name: $name,
        email: $email,
        specialization: $specialization,
        passwordHash: $passwordHash,
        qrId: $qrId,
        role: 'Utility Engineer',
        isApproved: false,
        createdAt: timestamp()
       })
       RETURN w`,
      {
        employeeId,
        name,
        email,
        specialization,
        passwordHash,
        qrId
      }
    );

    const worker = result.records[0].get('w').properties;

    return res.status(201).json({
      message: 'Engineer registered successfully. Your account is pending administrative activation.',
      worker: {
        id: worker.id,
        name: worker.name,
        email: worker.email,
        role: worker.role,
        specialization: worker.specialization,
        qrId: worker.qrId,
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
  qrLogin,
  passwordLogin,
  registerEngineer
};