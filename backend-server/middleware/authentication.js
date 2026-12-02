const jwt = require('jsonwebtoken');
const User = require('../models/User');

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('JWT_SECRET must be configured with at least 32 characters');
  }
  return secret;
}

async function authenticateToken(req, res, next) {
  const authorization = req.get('authorization') || '';
  const match = authorization.match(/^Bearer\s+(\S+)$/i);
  if (!match) {
    return res.status(401).json({ success: false, message: 'Authentication required.' });
  }

  const secret = getJwtSecret();
  let claims;
  try {
    claims = jwt.verify(match[1], secret, { algorithms: ['HS256'] });
  } catch (error) {
    const message = error instanceof jwt.TokenExpiredError
      ? 'Session expired. Please sign in again.'
      : 'Invalid authentication token.';
    return res.status(401).json({ success: false, message });
  }

  if (!claims || typeof claims.sub !== 'string') {
    return res.status(401).json({ success: false, message: 'Invalid authentication token.' });
  }

  const user = await User.findById(claims.sub).select('staffId name role active').lean();
  if (!user || !user.active) {
    return res.status(401).json({ success: false, message: 'Session is no longer valid. Please sign in again.' });
  }

  req.user = {
    id: user._id.toString(),
    staffId: user.staffId,
    name: user.name,
    role: user.role,
  };
  return next();
}

function authorizeRoles(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ success: false, message: 'You are not authorized to perform this action.' });
    }
    return next();
  };
}

module.exports = { authenticateToken, authorizeRoles, getJwtSecret };
