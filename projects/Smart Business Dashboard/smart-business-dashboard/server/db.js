const path = require("path");
const dotenv = require("dotenv");
const { Pool } = require("pg");

dotenv.config({ path: path.resolve(__dirname, "..", ".env") });

const missingVariables = ["PGUSER", "PGPASSWORD"].filter(
  (name) => !process.env[name]
);

if (missingVariables.length > 0) {
  const error = new Error(
    `Missing required PostgreSQL environment variable(s): ${missingVariables.join(", ")}.`
  );
  error.code = "DB_CONFIG_MISSING";
  throw error;
}

const port = Number(process.env.PGPORT || 5432);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PGPORT must be a valid TCP port number.");
}

const pool = new Pool({
  host: process.env.PGHOST || "localhost",
  port,
  database: process.env.PGDATABASE || "smart_business_dashboard",
  user: process.env.PGUSER,
  password: process.env.PGPASSWORD,
  ssl: process.env.NODE_ENV === "production" ? { rejectUnauthorized: true } : undefined
});

module.exports = pool;
