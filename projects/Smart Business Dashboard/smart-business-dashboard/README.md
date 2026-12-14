# Smart Business Dashboard

A local dashboard for managing customer and order records. It combines a browser-based interface with an Express API and PostgreSQL storage, and presents key record totals alongside clearly identified illustrative analytics.

## Features

- View, create, update, and delete customer records.
- View and create orders, and update order statuses.
- Search and filter customer and order lists.
- Review live customer and order information in the dashboard.
- See sample trend charts, product rankings, and activity content.

## Technology stack

- HTML5
- CSS3
- Vanilla JavaScript
- Node.js
- Express.js
- PostgreSQL
- `pg` (node-postgres)
- `dotenv`

## Requirements

- Node.js and npm
- A local PostgreSQL server and database
- A database that already has the schema described below

> This repository does not currently provide a verified database creation or migration script. The schema below documents what the application expects; it is not a database setup script. Do not assume the tables will be created automatically.

## Expected database schema

The application code queries these column names but does not define or validate their SQL types or the database foreign-key constraint. Treat the types and relationship below as documented expectations, and confirm them against your local database.

| Table | Columns |
| --- | --- |
| `customers` | `id VARCHAR(20)`, `name VARCHAR(100)`, `email VARCHAR(150)` |
| `orders` | `id VARCHAR(20)`, `customer_id VARCHAR(20)`, `product VARCHAR(150)`, `amount NUMERIC(10,2)`, `ordered_at TIMESTAMP WITHOUT TIME ZONE`, `status VARCHAR(20)` |

Expected relationship: `orders.customer_id` references `customers.id`.

Supported order statuses are `Pending`, `Processing`, `Shipped`, `Delivered`, and `Cancelled`.

## Local installation and startup

Run these commands from the project directory:

1. Install dependencies:

   ```powershell
   npm install
   ```

2. Configure the private project-root `.env` file as described in [Private PostgreSQL configuration](#private-postgresql-configuration).

3. Test the database connection:

   ```powershell
   node .\server\test-db.js
   ```

4. Start the application:

   ```powershell
   node .\server\server.js
   ```

5. Open [http://localhost:5000](http://localhost:5000).

The server listens on `127.0.0.1` at port `5000`.

## Private PostgreSQL configuration

Create a private `.env` file in the project root and configure these variables for your local PostgreSQL instance:

| Variable | Purpose | Application behavior |
| --- | --- | --- |
| `PGHOST` | PostgreSQL host | Defaults to `localhost` if omitted |
| `PGPORT` | PostgreSQL port | Defaults to `5432` if omitted |
| `PGDATABASE` | Database name | Defaults to `smart_business_dashboard` if omitted |
| `PGUSER` | Database user | Required |
| `PGPASSWORD` | Database password | Required |
Never commit or share `.env`. Use your own local database credentials and keep them private. The repository includes `.env.example` as a configuration reference.

## API endpoints

All endpoints are served under `/api`.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Check that the API is running |
| `GET` | `/api/customers` | List customers |
| `POST` | `/api/customers` | Create a customer |
| `PUT` | `/api/customers/:id` | Update a customer |
| `DELETE` | `/api/customers/:id` | Delete a customer |
| `GET` | `/api/orders` | List orders |
| `POST` | `/api/orders` | Create an order |
| `PUT` | `/api/orders/:id` | Update an order's status |

Deleting a customer who has associated orders returns HTTP `409 Conflict`; the customer must not be deleted while those orders are associated.

## Live data and illustrative content

Customer and order lists, order records, and Overview totals are loaded from PostgreSQL. Overview revenue is calculated from live orders and excludes cancelled orders. Recent orders and customer/order management views also use the database records.

The revenue and order trend charts, comparison percentages, conversion rate, product rankings, and activity feed are illustrative sample content, not live analytics. The interface labels these insights as illustrative or sample.

## Known limitations

- No automated test suite is currently configured.

## Security notice

This is a local development/demo project. Authentication and authorization are not implemented, so it is not ready for public deployment. Keep the server bound to localhost, do not expose it to a public network, and never commit or share `.env`.
