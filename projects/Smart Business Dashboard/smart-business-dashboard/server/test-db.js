async function testDatabaseConnection() {
  let pool;

  try {
    pool = require("./db");
    await pool.query("SELECT 1");
    console.log("PostgreSQL connection test succeeded.");
  } catch (error) {
    const code = error && typeof error === "object" ? error.code : undefined;

    console.error("PostgreSQL connection test failed.");
    if (code === "DB_CONFIG_MISSING") {
      console.error(error.message);
    } else if (typeof code === "string") {
      console.error(`PostgreSQL error code: ${code}`);
    }
    console.error("Check the connection settings in the project .env file.");
    process.exitCode = 1;
  } finally {
    if (pool) {
      await pool.end();
    }
  }
}

testDatabaseConnection();
