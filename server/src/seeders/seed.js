
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import pool from '../config/db.js';

// Convert a company name into a URL-friendly slug.
function createSlug(name) {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

// Validate required environment variables.
function getSeedConfig() {
  const config = {
    superAdminName: process.env.SEED_SUPER_ADMIN_NAME,
    superAdminEmail: process.env.SEED_SUPER_ADMIN_EMAIL,
    superAdminPassword: process.env.SEED_SUPER_ADMIN_PASSWORD,

    companyName: process.env.SEED_COMPANY_NAME,
    companyAdminEmail: process.env.SEED_COMPANY_ADMIN_EMAIL,
    companyAdminPassword: process.env.SEED_COMPANY_ADMIN_PASSWORD,

    employeeEmail: process.env.SEED_EMPLOYEE_EMAIL,
    employeePassword: process.env.SEED_EMPLOYEE_PASSWORD,
  };

  const missing = Object.entries(config)
    .filter(([, value]) => !value?.trim())
    .map(([key]) => key);

  if (missing.length > 0) {
    throw new Error(
      `Missing environment variables: ${missing.join(', ')}`
    );
  }

  // Normalize email addresses.
  config.superAdminEmail = config.superAdminEmail.trim().toLowerCase();
  config.companyAdminEmail = config.companyAdminEmail.trim().toLowerCase();
  config.employeeEmail = config.employeeEmail.trim().toLowerCase();

  return config;
}

// Create a company if it does not already exist.
async function createCompany(client, companyName) {
  const slug = createSlug(companyName);

  const result = await client.query(
    `INSERT INTO companies (name, slug)
     VALUES ($1, $2)
     ON CONFLICT (slug) DO NOTHING
     RETURNING id, name, slug`,
    [companyName, slug]
  );

  if (result.rows.length > 0) {
    console.log('Company created:', result.rows[0].name);
    return result.rows[0];
  }

  const existing = await client.query(
    `SELECT id, name, slug
     FROM companies
     WHERE slug = $1`,
    [slug]
  );

  if (existing.rows.length === 0) {
    throw new Error('Could not find or create company.');
  }

  console.log('Company already exists:', existing.rows[0].name);

  return existing.rows[0];
}

// Create a user if the email does not already exist.
async function createUser(client, {
  name,
  email,
  password,
  role,
  companyId = null,
  position = null,
}) {
  // Never store the original password.
  const passwordHash = await bcrypt.hash(password, 12);

  const result = await client.query(
    `INSERT INTO users (
      company_id,
      name,
      email,
      password_hash,
      role,
      position
    )
    VALUES ($1, $2, $3, $4, $5, $6)
    ON CONFLICT (email) DO NOTHING
    RETURNING id, name, email, role`,
    [companyId, name, email, passwordHash, role, position]
  );

  if (result.rows.length > 0) {
    console.log(`${role} created:`, email);
    return result.rows[0];
  }

  // Verify that an existing account belongs to the expected role
  // and company. Do not silently reuse an unrelated account.
  const existing = await client.query(
    `SELECT id, name, email, role, company_id
     FROM users
     WHERE email = $1`,
    [email]
  );

  const user = existing.rows[0];

  if (
    !user ||
    user.role !== role ||
    user.company_id !== companyId
  ) {
    throw new Error(
      `Email ${email} already belongs to a different account configuration.`
    );
  }

  console.log(`${role} already exists:`, email);

  return user;
}

// Create an initial trial subscription if one does not exist.
async function createSubscription(client, companyId) {
  const existing = await client.query(
    `SELECT id
     FROM subscriptions
     WHERE company_id = $1
       AND status IN ('trial', 'active')
     ORDER BY created_at DESC
     LIMIT 1`,
    [companyId]
  );

  if (existing.rows.length > 0) {
    console.log('Company already has an active or trial subscription.');
    return;
  }

  await client.query(
    `INSERT INTO subscriptions (
      company_id,
      plan_name,
      status,
      start_date,
      end_date
    )
    VALUES (
      $1,
      'Free Trial',
      'trial',
      CURRENT_DATE,
      CURRENT_DATE + 14
    )`,
    [companyId]
  );

  console.log('Initial trial subscription created.');
}

async function seedDatabase() {
  const config = getSeedConfig();

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    console.log('\nStarting TaskFlow database seeding...\n');

    // 1. Create Super Admin.
    const superAdmin = await createUser(client, {
      name: config.superAdminName,
      email: config.superAdminEmail,
      password: config.superAdminPassword,
      role: 'super_admin',
    });

    // 2. Create initial company.
    const company = await createCompany(
      client,
      config.companyName
    );

    // 3. Create Company Admin.
    await createUser(client, {
      name: 'Company Admin',
      email: config.companyAdminEmail,
      password: config.companyAdminPassword,
      role: 'company_admin',
      companyId: company.id,
      position: 'Administrator',
    });

    // 4. Create initial Employee.
    await createUser(client, {
      name: 'Demo Employee',
      email: config.employeeEmail,
      password: config.employeePassword,
      role: 'employee',
      companyId: company.id,
      position: 'Employee',
    });

    // 5. Create initial trial subscription.
    await createSubscription(client, company.id);

    await client.query('COMMIT');

    console.log('\n--------------------------------');
    console.log('TaskFlow database seeding complete!');
    console.log('--------------------------------');
    console.log('Super Admin:', superAdmin.email);
    console.log('Company:', company.name);
    console.log('Company ID:', company.id);
    console.log('\nNo passwords have been printed.');
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('\nSeeding failed:', error.message);
    throw error;
  } finally {
    client.release();
  }
}

seedDatabase()
  .catch(() => {
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
