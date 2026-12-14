# Smart Business Dashboard

A local Express and PostgreSQL dashboard for customer and order management. The Overview mixes live customer/order data with clearly labeled illustrative analytics, product rankings, and activity.

## Requirements

- Node.js and npm
- PostgreSQL
- A local database using the schema described below

## Database schema

The API expects these columns:

| Table | Columns |
| --- | --- |
| `customers` | `id VARCHAR(20)`, `name VARCHAR(100)`, `email VARCHAR(150)` |
| `orders` | `id VARCHAR(20)`, `customer_id VARCHAR(20)`, `product VARCHAR(150)`, `amount NUMERIC(10,2)`, `ordered_at TIMESTAMP`, `status VARCHAR(20)` |

`orders.customer_id` references `customers.id`. The customer delete endpoint refuses deletion while related orders exist. The current database has no unique index on `customers.email`; the API serializes customer email checks, but direct database writers are not protected by a uniqueness constraint.

## Local setup

1. Install the project dependencies from this directory:

   ```powershell
   npm install
   ```

2. Configure a private project-root `.env` file with `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, and `PGPASSWORD`. Use your own local PostgreSQL connection values and keep the file private.

3. Check the PostgreSQL connection:

   ```powershell
   node .\server\test-db.js
   ```

4. Start the dashboard:

   ```powershell
   node .\server\server.js
   ```

5. Open [http://localhost:5000](http://localhost:5000).

## API

- `GET /api/health`
- `GET /api/customers`
- `POST /api/customers`
- `PUT /api/customers/:id`
- `DELETE /api/customers/:id` — returns `409` if the customer has orders
- `GET /api/orders`
- `PUT /api/orders/:id` — accepts one of `Pending`, `Processing`, `Shipped`, `Delivered`, or `Cancelled`

Successful customer and order list responses use `{ success, count, data }`. Mutations use parameterized SQL and return safe JSON errors without database details.

## Data notes

- Customer and order lists, Overview totals, and order-status updates use PostgreSQL.
- Revenue totals exclude cancelled orders.
- Trend percentages, conversion rate, revenue chart, product rankings, and Activity entries are illustrative sample content, not live analytics.
- The legacy JSON files in `server/data` are not used by the API routes.

There is no automated test suite configured in `npm test` yet. Use the connection check above and verify endpoint behavior against a local database; do not use production records for destructive testing.