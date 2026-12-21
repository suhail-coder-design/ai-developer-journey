const express = require("express");
const { randomBytes } = require("crypto");
const pool = require("./db");

const router = express.Router();
router.use((request, response, next) => {
  const isMutatingMethod = ["POST", "PUT", "PATCH", "DELETE"].includes(
    request.method
  );

  if (process.env.NODE_ENV === "production" && isMutatingMethod) {
    return response.status(403).json({
      success: false,
      message: "This public demo is read-only."
    });
  }

  return next();
});

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ORDER_STATUSES = new Set([
  "Pending",
  "Processing",
  "Shipped",
  "Delivered",
  "Cancelled"
]);
const MAX_ORDER_AMOUNT_CENTS = 9999999999;

function characterCount(value) {
  return Array.from(value).length;
}

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function getDaysInMonth(year, month) {
  if (month === 2) {
    return isLeapYear(year) ? 29 : 28;
  }

  if (month === 4 || month === 6 || month === 9 || month === 11) {
    return 30;
  }

  return 31;
}

function parseAmountToCents(amount) {
  let raw;
  if (typeof amount === "number") {
    if (!Number.isFinite(amount)) {
      return null;
    }
    raw = String(amount);
  } else if (typeof amount === "string") {
    raw = amount.trim();
    if (!raw) {
      return null;
    }
  } else {
    return null;
  }

  const match = raw.match(
    /^([+-])?(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:[eE]([+-]?\d+))?$/
  );
  if (!match) {
    return null;
  }

  const sign = match[1] === "-" ? -1 : 1;
  const intPart = match[2] || "";
  const fracPart = match[4] !== undefined ? match[4] : (match[3] || "");
  const exponent = match[5] ? Number(match[5]) : 0;
  const combinedDigits = intPart + fracPart;

  if (/^0+$/.test(combinedDigits)) {
    return 0;
  }

  if (!Number.isSafeInteger(exponent)) {
    return exponent > 0 ? sign * Infinity : 0;
  }

  const digits = combinedDigits.replace(/^0+/, "");
  const shift = exponent - fracPart.length + 2;

  if (shift >= 0) {
    if (digits.length + shift > 10) {
      return sign * Infinity;
    }

    return sign * Number(digits + "0".repeat(shift));
  }

  const decimalPlaces = -shift;
  if (decimalPlaces > digits.length) {
    return 0;
  }

  const splitIndex = digits.length - decimalPlaces;
  const wholeCentsStr = splitIndex > 0 ? digits.slice(0, splitIndex) : "0";
  if (wholeCentsStr.length > 10) {
    return sign * Infinity;
  }

  let cents = Number(wholeCentsStr);
  if (digits[splitIndex] >= "5") {
    cents += 1;
  }

  return cents === 0 ? 0 : sign * cents;
}

async function lockCustomerEmail(client, email) {
  await client.query(
    "SELECT pg_advisory_xact_lock(hashtext($1))",
    [email.toLowerCase()]
  );
}

router.get("/health", (request, response) => {
  response.json({
    success: true,
    message: "Smart Business Dashboard API is running"
  });
});

router.get("/customers", async (request, response) => {
  try {
    const result = await pool.query("SELECT id, name, email FROM customers");
    const rows = result.rows;

    response.json({
      success: true,
      count: rows.length,
      data: rows
    });
  } catch (error) {
    console.error("Failed to fetch customers:", error);
    response.status(500).json({
      success: false,
      message: "Failed to fetch customers"
    });
  }
});

router.post("/customers", async (request, response) => {
  const { name, email } = request.body || {};

  if (
    typeof name !== "string" ||
    typeof email !== "string" ||
    !name.trim() ||
    !email.trim()
  ) {
    return response.status(400).json({
      success: false,
      message: "Name and email are required and must be non-empty strings"
    });
  }

  const trimmedName = name.trim();
  const trimmedEmail = email.trim();

  if (
    characterCount(trimmedName) > 100 ||
    characterCount(trimmedEmail) > 150 ||
    !EMAIL_PATTERN.test(trimmedEmail)
  ) {
    return response.status(400).json({
      success: false,
      message: "Name and email must fit the database limits, and email must be valid"
    });
  }

  const id = `CUST-${randomBytes(7).toString("hex").toUpperCase()}`;
  let client;
  let transactionOpen = false;
  let releaseError = null;

  try {
    client = await pool.connect();
    await client.query("BEGIN");
    transactionOpen = true;
    await lockCustomerEmail(client, trimmedEmail);

    const duplicateEmail = await client.query(
      "SELECT 1 FROM customers WHERE LOWER(email) = LOWER($1) LIMIT 1",
      [trimmedEmail]
    );

    if (duplicateEmail.rowCount > 0) {
      await client.query("ROLLBACK");
      transactionOpen = false;
      return response.status(409).json({
        success: false,
        message: "A customer with that email already exists"
      });
    }

    const result = await client.query(
      `INSERT INTO customers (id, name, email)
       VALUES ($1, $2, $3)
       RETURNING id, name, email`,
      [id, trimmedName, trimmedEmail]
    );

    await client.query("COMMIT");
    transactionOpen = false;

    return response.status(201).json({
      success: true,
      data: result.rows[0]
    });
  } catch (error) {
    if (transactionOpen && client) {
      try {
        await client.query("ROLLBACK");
        transactionOpen = false;
      } catch (rollbackError) {
        console.error("Failed to roll back customer creation:", rollbackError);
        releaseError = rollbackError;
      }
    }

    if (error && error.code === "23505") {
      return response.status(409).json({
        success: false,
        message: "A customer with that ID or email already exists"
      });
    }

    console.error("Failed to create customer:", error);
    return response.status(500).json({
      success: false,
      message: "Failed to create customer"
    });
  } finally {
    if (client) {
      client.release(releaseError);
    }
  }
});

router.put("/customers/:id", async (request, response) => {
  const { id } = request.params;
  const { name, email } = request.body || {};

  if (typeof id !== "string" || !/^CUST-[A-Z0-9]{1,15}$/.test(id)) {
    return response.status(400).json({
      success: false,
      message: "A valid customer ID is required"
    });
  }

  if (
    typeof name !== "string" ||
    typeof email !== "string" ||
    !name.trim() ||
    !email.trim()
  ) {
    return response.status(400).json({
      success: false,
      message: "Name and email are required and must be non-empty strings"
    });
  }

  const trimmedName = name.trim();
  const trimmedEmail = email.trim();

  if (
    characterCount(trimmedName) > 100 ||
    characterCount(trimmedEmail) > 150 ||
    !EMAIL_PATTERN.test(trimmedEmail)
  ) {
    return response.status(400).json({
      success: false,
      message: "A valid name and email address are required"
    });
  }

  let client;
  let transactionOpen = false;
  let releaseError = null;

  try {
    client = await pool.connect();
    await client.query("BEGIN");
    transactionOpen = true;
    await lockCustomerEmail(client, trimmedEmail);

    const duplicateEmail = await client.query(
      `SELECT 1
       FROM customers
       WHERE LOWER(email) = LOWER($1) AND id <> $2
       LIMIT 1`,
      [trimmedEmail, id]
    );

    if (duplicateEmail.rowCount > 0) {
      await client.query("ROLLBACK");
      transactionOpen = false;
      return response.status(409).json({
        success: false,
        message: "A customer with that email already exists"
      });
    }

    const result = await client.query(
      `UPDATE customers
       SET name = $2, email = $3
       WHERE id = $1
       RETURNING id, name, email`,
      [id, trimmedName, trimmedEmail]
    );

    if (result.rows.length === 0) {
      await client.query("ROLLBACK");
      transactionOpen = false;
      return response.status(404).json({
        success: false,
        message: "Customer not found"
      });
    }

    await client.query("COMMIT");
    transactionOpen = false;

    return response.status(200).json({
      success: true,
      data: result.rows[0]
    });
  } catch (error) {
    if (transactionOpen && client) {
      try {
        await client.query("ROLLBACK");
        transactionOpen = false;
      } catch (rollbackError) {
        console.error("Failed to roll back customer update:", rollbackError);
        releaseError = rollbackError;
      }
    }

    if (error && error.code === "23505") {
      return response.status(409).json({
        success: false,
        message: "A customer with that email already exists"
      });
    }

    console.error("Failed to update customer:", error);
    return response.status(500).json({
      success: false,
      message: "Failed to update customer"
    });
  } finally {
    if (client) {
      client.release(releaseError);
    }
  }
});

router.delete("/customers/:id", async (request, response) => {
  const { id } = request.params;

  if (typeof id !== "string" || !/^CUST-[A-Z0-9]{1,15}$/.test(id)) {
    return response.status(400).json({
      success: false,
      message: "A valid customer ID is required"
    });
  }

  let client;
  let transactionOpen = false;
  let releaseError = null;

  try {
    client = await pool.connect();
    await client.query("BEGIN");
    transactionOpen = true;

    const customerResult = await client.query(
      "SELECT id FROM customers WHERE id = $1 FOR UPDATE",
      [id]
    );

    if (customerResult.rowCount === 0) {
      await client.query("ROLLBACK");
      transactionOpen = false;
      return response.status(404).json({
        success: false,
        message: "Customer not found"
      });
    }

    const ordersResult = await client.query(
      "SELECT 1 FROM orders WHERE customer_id = $1 LIMIT 1",
      [id]
    );

    if (ordersResult.rowCount > 0) {
      await client.query("ROLLBACK");
      transactionOpen = false;
      return response.status(409).json({
        success: false,
        message: "Customer has associated orders and cannot be deleted"
      });
    }

    const deleteResult = await client.query(
      "DELETE FROM customers WHERE id = $1 RETURNING id",
      [id]
    );

    if (deleteResult.rowCount === 0) {
      await client.query("ROLLBACK");
      transactionOpen = false;
      return response.status(404).json({
        success: false,
        message: "Customer not found"
      });
    }

    await client.query("COMMIT");
    transactionOpen = false;

    return response.status(200).json({
      success: true,
      message: "Customer deleted"
    });
  } catch (error) {
    if (transactionOpen && client) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        console.error("Failed to roll back customer deletion:", rollbackError);
        releaseError = rollbackError;
      }

      transactionOpen = false;
    }

    if (
      error &&
      error.code === "23503" &&
      error.constraint === "fk_customer"
    ) {
      return response.status(409).json({
        success: false,
        message: "Customer has associated orders and cannot be deleted"
      });
    }

    console.error("Failed to delete customer:", error);
    return response.status(500).json({
      success: false,
      message: "Failed to delete customer"
    });
  } finally {
    if (client) {
      client.release(releaseError);
    }
  }
});

router.get("/orders", async (request, response) => {
  try {
    const result = await pool.query(`
      SELECT
        id,
        customer_id AS "customerId",
        product,
        amount::double precision AS amount,
        ordered_at AS "date",
        status
      FROM orders
      ORDER BY ordered_at DESC
    `);
    const rows = result.rows;

    response.json({
      success: true,
      count: rows.length,
      data: rows
    });
  } catch (error) {
    console.error("Failed to fetch orders:", error);
    response.status(500).json({
      success: false,
      message: "Failed to fetch orders"
    });
  }
});

router.post("/orders", async (request, response) => {
  const { customerId, product, amount, date, status } = request.body || {};

  if (
    typeof customerId !== "string" ||
    !customerId.trim() ||
    characterCount(customerId.trim()) > 20
  ) {
    return response.status(400).json({
      success: false,
      message: "A valid customer ID is required"
    });
  }

  if (
    typeof product !== "string" ||
    !product.trim() ||
    characterCount(product.trim()) > 150
  ) {
    return response.status(400).json({
      success: false,
      message: "Product name is required and must be 150 characters or fewer"
    });
  }

  const amountCents = parseAmountToCents(amount);
  if (amountCents === null) {
    return response.status(400).json({
      success: false,
      message: "Order amount must be a valid number"
    });
  }

  if (amountCents <= 0 || amountCents > MAX_ORDER_AMOUNT_CENTS) {
    return response.status(400).json({
      success: false,
      message: "Order amount must be greater than zero and fit within database limits"
    });
  }

  const normalizedAmount = amountCents / 100;

  if (typeof date !== "string" || !date.trim()) {
    return response.status(400).json({
      success: false,
      message: "A valid order date is required"
    });
  }

  const trimmedDate = date.trim();
  const dateMatch = trimmedDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!dateMatch) {
    return response.status(400).json({
      success: false,
      message: "A valid order date is required"
    });
  }

  const year = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const day = Number(dateMatch[3]);

  if (
    year < 1000 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > getDaysInMonth(year, month)
  ) {
    return response.status(400).json({
      success: false,
      message: "A valid order date is required"
    });
  }

  const parsedDate = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  if (
    Number.isNaN(parsedDate.getTime()) ||
    parsedDate.getUTCFullYear() !== year ||
    parsedDate.getUTCMonth() !== month - 1 ||
    parsedDate.getUTCDate() !== day
  ) {
    return response.status(400).json({
      success: false,
      message: "A valid order date is required"
    });
  }

  if (typeof status !== "string" || !ORDER_STATUSES.has(status)) {
    return response.status(400).json({
      success: false,
      message: "A supported order status is required"
    });
  }

  const trimmedCustomerId = customerId.trim();
  const trimmedProduct = product.trim();
  const id = `ORD-${randomBytes(7).toString("hex").toUpperCase()}`;

  try {
    const customerCheck = await pool.query(
      "SELECT id FROM customers WHERE id = $1 LIMIT 1",
      [trimmedCustomerId]
    );

    if (customerCheck.rowCount === 0) {
      return response.status(404).json({
        success: false,
        message: "Selected customer was not found"
      });
    }

    const result = await pool.query(
      `INSERT INTO orders (id, customer_id, product, amount, ordered_at, status)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING
         id,
         customer_id AS "customerId",
         product,
         amount::double precision AS amount,
         ordered_at AS "date",
         status`,
      [id, trimmedCustomerId, trimmedProduct, normalizedAmount, parsedDate.toISOString(), status]
    );

    return response.status(201).json({
      success: true,
      data: result.rows[0]
    });
  } catch (error) {
    if (error && error.code === "23505") {
      return response.status(409).json({
        success: false,
        message: "An order with that ID already exists"
      });
    }

    if (error && error.code === "23503") {
      return response.status(400).json({
        success: false,
        message: "Selected customer does not exist"
      });
    }

    console.error("Failed to create order:", error);
    return response.status(500).json({
      success: false,
      message: "Failed to create order"
    });
  }
});

router.put("/orders/:id", async (request, response) => {
  const { id } = request.params;
  const { status } = request.body || {};

  if (
    typeof id !== "string" ||
    !id.trim() ||
    id !== id.trim() ||
    characterCount(id) > 20
  ) {
    return response.status(400).json({
      success: false,
      message: "A valid order ID is required"
    });
  }

  if (typeof status !== "string" || !ORDER_STATUSES.has(status)) {
    return response.status(400).json({
      success: false,
      message: "A supported order status is required"
    });
  }

  try {
    const result = await pool.query(
      `UPDATE orders
       SET status = $2
       WHERE id = $1
       RETURNING
         id,
         customer_id AS "customerId",
         product,
         amount::double precision AS amount,
         ordered_at AS "date",
         status`,
      [id, status]
    );

    if (result.rowCount === 0) {
      return response.status(404).json({
        success: false,
        message: "Order not found"
      });
    }

    return response.status(200).json({
      success: true,
      data: result.rows[0]
    });
  } catch (error) {
    console.error("Failed to update order status:", error);
    return response.status(500).json({
      success: false,
      message: "Failed to update order status"
    });
  }
});

module.exports = router;