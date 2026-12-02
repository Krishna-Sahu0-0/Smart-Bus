require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const User = require('../models/User');

async function migrateUserPins() {
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is not configured');
  await mongoose.connect(process.env.MONGODB_URI);

  let migrated = 0;
  const cursor = User.collection.find(
    { pin: { $exists: true } },
    { projection: { pin: 1, pinHash: 1 } },
  );
  for await (const user of cursor) {
    if (typeof user.pin !== 'string' || !user.pin) {
      throw new Error(`User ${user._id} has an invalid legacy PIN; resolve it before migration`);
    }
    const hasHash = typeof user.pinHash === 'string' && user.pinHash.length > 0;
    const update = {
      $unset: { pin: '' },
      ...(!hasHash ? { $set: { pinHash: await bcrypt.hash(user.pin, 12) } } : {}),
    };
    const result = await User.collection.updateOne(
      {
        _id: user._id,
        pin: { $exists: true },
        ...(hasHash ? { pinHash: user.pinHash } : { pinHash: { $exists: false } }),
      },
      update,
    );
    if (result.modifiedCount !== 1) {
      throw new Error(`Could not safely migrate PIN for user ${user._id}; rerun after resolving the conflict`);
    }
    migrated += 1;
  }

  console.log(`Migrated ${migrated} legacy user PIN record(s).`);
}

migrateUserPins()
  .catch((error) => {
    console.error(`User PIN migration failed: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
