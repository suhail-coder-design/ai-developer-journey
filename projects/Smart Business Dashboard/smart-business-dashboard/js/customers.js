export const customers = [];

export async function loadCustomers() {
  const response = await fetch("/api/customers");

  if (!response.ok) {
    throw new Error(`Customer request failed with HTTP ${response.status}.`);
  }

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new Error("Customer API returned invalid JSON.");
  }

  if (
    !payload ||
    payload.success !== true ||
    !Array.isArray(payload.data) ||
    !payload.data.every(
      (customer) =>
        customer &&
        typeof customer.id === "string" &&
        typeof customer.name === "string" &&
        typeof customer.email === "string"
    )
  ) {
    throw new Error("Customer API returned an invalid customer list.");
  }

  customers.splice(0, customers.length, ...payload.data);
  return customers;
}

export async function createCustomer(name, email) {
  const response = await fetch("/api/customers", {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ name, email })
  });

  let payload;
  try {
    payload = await response.json();
  } catch {
    if (!response.ok) {
      throw new Error(`Customer creation failed with HTTP ${response.status}.`);
    }
    throw new Error("Customer API returned invalid JSON.");
  }

  if (!response.ok) {
    const message =
      payload && typeof payload.message === "string"
        ? payload.message
        : `Customer creation failed with HTTP ${response.status}.`;
    throw new Error(message);
  }

  const customer = payload && payload.data;
  if (
    !payload ||
    payload.success !== true ||
    !customer ||
    typeof customer.id !== "string" ||
    typeof customer.name !== "string" ||
    typeof customer.email !== "string"
  ) {
    throw new Error("Customer API returned an invalid customer.");
  }

  customers.splice(customers.length, 0, customer);
  return customer;
}

export async function updateCustomer(id, name, email) {
  const existingCustomer = customers.find((customer) => customer.id === id);
  if (!existingCustomer) {
    throw new Error("That customer is no longer available. Refresh the customer list and try again.");
  }

  const response = await fetch(`/api/customers/${encodeURIComponent(id)}`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ name, email })
  });

  let payload;
  try {
    payload = await response.json();
  } catch {
    if (!response.ok) {
      throw new Error(`Customer update failed with HTTP ${response.status}.`);
    }
    throw new Error("Customer API returned invalid JSON.");
  }

  if (!response.ok) {
    const message =
      payload && typeof payload.message === "string"
        ? payload.message
        : `Customer update failed with HTTP ${response.status}.`;
    throw new Error(message);
  }

  const customer = payload && payload.data;
  if (
    !payload ||
    payload.success !== true ||
    !customer ||
    customer.id !== id ||
    typeof customer.name !== "string" ||
    typeof customer.email !== "string"
  ) {
    throw new Error("Customer API returned an invalid customer.");
  }

  Object.assign(existingCustomer, customer);
  return existingCustomer;
}

export async function deleteCustomer(id) {
  const existingCustomer = customers.find((customer) => customer.id === id);
  if (!existingCustomer) {
    throw new Error("That customer is no longer available. Refresh the customer list and try again.");
  }

  let response;
  try {
    response = await fetch(`/api/customers/${encodeURIComponent(id)}`, {
      method: "DELETE"
    });
  } catch {
    throw new Error("Could not reach the server. Check your connection and try again.");
  }

  if (response.status === 409) {
    throw new Error("This customer cannot be deleted because they have associated orders.");
  }
  if (response.status === 404) {
    throw new Error("This customer no longer exists. Refresh the customer list before trying again.");
  }

  let payload;
  try {
    payload = await response.json();
  } catch {
    if (!response.ok) {
      throw new Error(`Customer deletion failed with HTTP ${response.status}.`);
    }
    throw new Error("Customer API returned invalid JSON.");
  }

  if (!response.ok) {
    const message =
      response.status < 500 && payload && typeof payload.message === "string"
        ? payload.message
        : "Could not delete this customer right now. Please try again.";
    throw new Error(message);
  }

  if (!payload || payload.success !== true) {
    throw new Error("Customer API returned an invalid deletion response.");
  }

  const customerIndex = customers.findIndex((customer) => customer.id === id);
  if (customerIndex !== -1) {
    customers.splice(customerIndex, 1);
  }

  return existingCustomer;
}