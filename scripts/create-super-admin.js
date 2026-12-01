const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const crypto = require('crypto');
require('dotenv').config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/techng_lms';

const email = process.argv[2] || 'admin@techng.in';
const password = process.argv[3] || 'SuperAdmin@123';
const firstName = process.argv[4] || 'Super';
const lastName = process.argv[5] || 'Admin';

const adminSchema = new mongoose.Schema(
  {
    _id: { type: String, default: () => crypto.randomUUID() },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true },
    firstName: { type: String, required: true, trim: true },
    lastName: { type: String, trim: true, default: null },
    phone: { type: String, default: null },
    role: { type: String, default: 'super_admin', enum: ['super_admin', 'admin', 'trainer', 'support', 'finance'] },
    status: { type: String, default: 'active', enum: ['active', 'inactive', 'suspended'] },
    permissions: { type: [String], default: [] },
    isEmailVerified: { type: Boolean, default: true },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'admins' }
);

const Admin = mongoose.model('Admin', adminSchema);

async function run() {
  console.log(`Connecting to MongoDB at: ${MONGODB_URI.replace(/\/\/([^:]+):([^@]+)@/, '//***:***@')}`);
  await mongoose.connect(MONGODB_URI);

  const normalizedEmail = email.toLowerCase().trim();
  const hashedPassword = await bcrypt.hash(password, 12);

  const existing = await Admin.findOne({ email: normalizedEmail });

  if (existing) {
    existing.password = hashedPassword;
    existing.role = 'super_admin';
    existing.status = 'active';
    existing.firstName = firstName;
    existing.lastName = lastName;
    existing.deletedAt = null;
    await existing.save();
    console.log(`✅ Existing admin found. Updated and promoted to SUPER_ADMIN:`);
  } else {
    const newAdmin = await Admin.create({
      _id: crypto.randomUUID(),
      email: normalizedEmail,
      password: hashedPassword,
      firstName,
      lastName,
      role: 'super_admin',
      status: 'active',
      isEmailVerified: true,
    });
    console.log(`✅ New SUPER_ADMIN created successfully:`);
  }

  console.log(`   Email:    ${normalizedEmail}`);
  console.log(`   Password: ${password}`);
  console.log(`   Role:     super_admin`);
  console.log(`   Status:   active`);
  console.log(`\nYou can now log in at https://admin.techng.in or via API.`);

  await mongoose.disconnect();
}

run().catch((err) => {
  console.error('❌ Failed to create Super Admin:', err);
  process.exit(1);
});

