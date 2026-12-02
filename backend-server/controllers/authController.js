const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { getJwtSecret } = require('../middleware/authentication');

const invalidCredentials = () => ({
  success: false,
  message: 'Invalid staff ID or PIN.',
});

function safeUser(user) {
  return {
    staffId: user.staffId,
    name: user.name,
    role: user.role,
  };
}

async function login(req, res) {
  const { staffId, pin } = req.body || {};
  if (
    typeof staffId !== 'string'
    || !staffId.trim()
    || staffId.length > 128
    || typeof pin !== 'string'
    || !pin
    || pin.length > 128
  ) {
    return res.status(400).json({ success: false, message: 'Staff ID and PIN are required.' });
  }

  const user = await User.findOne({ staffId: staffId.trim() }).select('+pinHash').lean();
  const pinMatches = user && user.pinHash ? await bcrypt.compare(pin, user.pinHash) : false;
  if (!user || !user.active || !pinMatches) {
    return res.status(401).json(invalidCredentials());
  }

  const token = jwt.sign({}, getJwtSecret(), {
    algorithm: 'HS256',
    subject: user._id.toString(),
    expiresIn: process.env.JWT_ACCESS_TOKEN_EXPIRES_IN || '15m',
  });

  return res.json({
    success: true,
    token,
    user: safeUser(user),
  });
}

module.exports = { login };
