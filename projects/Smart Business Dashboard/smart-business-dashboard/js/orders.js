import { customers, loadCustomers } from "./customers.js";
import {
  filterOrdersByDateRange,
  getDateRangeLabel,
  getSelectedDateRange,
  renderDashboardMetrics
} from "./dashboard.js";

export const orders = [];

export async function loadOrders() {
  const response = await fetch("/api/orders");

  if (!response.ok) {
    throw new Error(`Orders request failed with HTTP ${response.status}.`);
  }

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new Error("Orders API returned invalid JSON.");
  }

  if (
    !payload ||
    payload.success !== true ||
    !Array.isArray(payload.data) ||
    !payload.data.every(
      (order) =>
        order &&
        typeof order.id === "string" &&
        typeof order.customerId === "string" &&
        typeof order.product === "string" &&
        Number.isFinite(order.amount) &&
        typeof order.date === "string" &&
        typeof order.status === "string"
    )
  ) {
    throw new Error("Orders API returned an invalid order list.");
  }

  orders.splice(0, orders.length, ...payload.data);
  return orders;
}

export async function createOrder({ customerId, product, amount, date, status }) {
  const response = await fetch("/api/orders", {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ customerId, product, amount, date, status })
  });

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new Error("Orders API returned invalid JSON.");
  }

  if (!response.ok) {
    const message =
      payload &&
      typeof payload.message === "string" &&
      payload.message.trim()
        ? payload.message
        : `Order creation failed with HTTP ${response.status}.`;
    throw new Error(message);
  }

  if (
    !payload ||
    payload.success !== true ||
    !payload.data ||
    typeof payload.data.id !== "string"
  ) {
    throw new Error("Orders API returned an invalid order record.");
  }

  return payload.data;
}

const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD"
});

const dateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC"
});

const statusClassNames = new Map([
  ["Pending", "status-pending"],
  ["Processing", "status-processing"],
  ["Shipped", "status-shipped"],
  ["Delivered", "status-delivered"],
  ["Cancelled", "status-cancelled"]
]);

const validStatuses = Array.from(statusClassNames.keys());
const validStatusSet = new Set(validStatuses);
const avatarColors = [
  "avatar-lilac",
  "avatar-blue",
  "avatar-cyan",
  "avatar-rose",
  "avatar-green"
];
let customerById = new Map();
let avatarColorById = new Map();

let searchQuery = "";
let statusFilter = "all";
let managementInitialized = false;
const updatingOrderIds = new Set();

function getInitials(name) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join("")
    .toUpperCase();
}

function createCustomerCell(order, customerById, avatarColorById) {
  const customer = customerById.get(order.customerId);
  const customerName = customer && customer.name ? customer.name : "Unknown customer";
  const cell = document.createElement("td");
  const customerCell = document.createElement("span");
  const avatar = document.createElement("span");
  const customerCopy = document.createElement("span");
  const name = document.createElement("span");

  customerCell.className = "customer-cell";
  avatar.className = `customer-avatar ${avatarColorById.get(order.customerId) || "avatar-neutral"}`;
  avatar.setAttribute("aria-hidden", "true");
  avatar.textContent = customer ? getInitials(customerName) : "?";
  customerCopy.className = "customer-copy";
  name.className = "customer-name";
  name.textContent = customerName;

  customerCopy.append(name);
  customerCell.append(avatar, customerCopy);
  cell.append(customerCell);
  return cell;
}

function createDateCell(dateValue) {
  const cell = document.createElement("td");
  const date = document.createElement("time");
  const parsedDate = new Date(dateValue);

  if (Number.isNaN(parsedDate.getTime())) {
    date.textContent = "Date unavailable";
  } else {
    date.dateTime = dateValue;
    date.textContent = dateFormatter.format(parsedDate);
  }

  cell.append(date);
  return cell;
}

function createStatusCell(order, editable) {
  const statusName = order.status || "Unknown";
  const cell = document.createElement("td");

  if (editable) {
    const select = document.createElement("select");
    select.className = `status status-control ${statusClassNames.get(statusName) || "status-unknown"}`;
    select.setAttribute("aria-label", `Update status for order ${order.id || "unknown order"}`);
    select.dataset.orderId = order.id || "";
    select.disabled = updatingOrderIds.has(order.id);

    if (!validStatusSet.has(statusName)) {
      const unknownOption = document.createElement("option");
      unknownOption.value = statusName;
      unknownOption.textContent = statusName;
      unknownOption.disabled = true;
      select.append(unknownOption);
    }

    validStatuses.forEach((status) => {
      const option = document.createElement("option");
      option.value = status;
      option.textContent = status;
      select.append(option);
    });

    select.value = statusName;
    cell.append(select);
    return cell;
  }

  const badge = document.createElement("span");
  const indicator = document.createElement("span");
  const label = document.createElement("span");

  badge.className = `status ${statusClassNames.get(statusName) || "status-unknown"}`;
  indicator.setAttribute("aria-hidden", "true");
  label.textContent = statusName;
  badge.append(indicator, label);
  cell.append(badge);
  return cell;
}

function createOrderRow(order, editableStatus) {
  const row = document.createElement("tr");
  const orderIdCell = document.createElement("td");
  const orderId = document.createElement("span");
  const productCell = document.createElement("td");
  const amountCell = document.createElement("td");

  orderId.className = "order-id";
  orderId.textContent = order.id || "Unknown order";
  orderIdCell.append(orderId);

  productCell.className = "order-product";
  productCell.textContent = order.product || "Unknown product";

  amountCell.className = "amount-cell";
  amountCell.textContent = Number.isFinite(order.amount)
    ? currencyFormatter.format(order.amount)
    : "Amount unavailable";

  row.append(
    orderIdCell,
    createCustomerCell(order, customerById, avatarColorById),
    productCell,
    createDateCell(order.date),
    amountCell,
    createStatusCell(order, editableStatus)
  );
  return row;
}

function renderOrderRows(tableBody, orderList, editableStatus, emptyMessage) {
  const rows = document.createDocumentFragment();

  if (orderList.length === 0) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.className = "orders-empty";
    cell.colSpan = 6;
    cell.textContent = emptyMessage;
    row.append(cell);
    rows.append(row);
  } else {
    orderList.forEach((order) => {
      rows.append(createOrderRow(order, editableStatus));
    });
  }

  tableBody.replaceChildren(rows);
}

function refreshCustomerLookups() {
  const validCustomers = customers.filter(
    (customer) => customer && customer.id != null
  );
  customerById = new Map(
    validCustomers.map((customer) => [customer.id, customer])
  );
  avatarColorById = new Map(
    validCustomers.map((customer, index) => [
      customer.id,
      avatarColors[index % avatarColors.length]
    ])
  );
}

function getFilteredOrders() {
  const query = searchQuery.trim().toLowerCase();

  return orders.filter((order) => {
    if (statusFilter !== "all" && order.status !== statusFilter) {
      return false;
    }

    if (!query) {
      return true;
    }

    const customer = customerById.get(order.customerId);
    const searchableValues = [
      order.id,
      customer && customer.name,
      order.product
    ];

    return searchableValues.some(
      (value) => typeof value === "string" && value.toLowerCase().includes(query)
    );
  });
}

export function renderOrders() {
  refreshCustomerLookups();
  renderDashboardMetrics(customers, orders);

  const overviewTableBody = document.querySelector("#orders-table-body");

  if (!overviewTableBody) {
    throw new Error("Cannot render orders: the Recent Orders table body was not found.");
  }

  const activeRange = getSelectedDateRange();
  const rangeLabel = getDateRangeLabel(activeRange);
  const overviewOrders = filterOrdersByDateRange(orders, activeRange);
  const overviewEmptyMessage =
    orders.length === 0
      ? "No orders are available yet."
      : `No orders found for ${rangeLabel}.`;

  renderOrderRows(overviewTableBody, overviewOrders, false, overviewEmptyMessage);

  const overviewCount = document.querySelector("#orders-count");
  if (overviewCount) {
    overviewCount.textContent =
      activeRange === "all"
        ? `Showing ${overviewOrders.length} orders`
        : `Showing ${overviewOrders.length} of ${orders.length} orders (${rangeLabel})`;
  }

  const managementTableBody = document.querySelector("#management-orders-table-body");
  if (managementTableBody) {
    const visibleOrders = getFilteredOrders();
    const emptyMessage =
      orders.length === 0
        ? "No orders are available yet."
        : "No orders match your search and status filter. Try changing or clearing your filters.";
    renderOrderRows(managementTableBody, visibleOrders, true, emptyMessage);

    const managementCount = document.querySelector("#management-orders-count");
    if (managementCount) {
      managementCount.textContent =
        `Showing ${visibleOrders.length} of ${orders.length} orders`;
    }
  }
}

export function initializeOrdersManagement() {
  if (managementInitialized) {
    return;
  }

  const searchInput = document.querySelector("#orders-search");
  const filterSelect = document.querySelector("#orders-status-filter");
  const tableBody = document.querySelector("#management-orders-table-body");
  const feedback = document.querySelector("#orders-feedback");

  if (!searchInput || !filterSelect || !tableBody || !feedback) {
    throw new Error("Cannot initialize Orders Management: required controls were not found.");
  }

  searchInput.addEventListener("input", () => {
    searchQuery = searchInput.value;
    feedback.textContent = "";
    feedback.removeAttribute("data-state");
    renderOrders();
  });

  filterSelect.addEventListener("change", () => {
    const nextFilter = filterSelect.value;
    if (nextFilter !== "all" && !validStatusSet.has(nextFilter)) {
      filterSelect.value = statusFilter;
      feedback.dataset.state = "error";
      feedback.textContent = "Choose one of the available order statuses.";
      return;
    }

    statusFilter = nextFilter;
    feedback.textContent = "";
    feedback.removeAttribute("data-state");
    renderOrders();
  });

  tableBody.addEventListener("change", async (event) => {
    const control = event.target;
    if (!(control instanceof HTMLSelectElement) || !control.matches(".status-control")) {
      return;
    }

    const order = orders.find((item) => item.id === control.dataset.orderId);
    if (!order) {
      feedback.dataset.state = "error";
      feedback.textContent = "That order could not be found. Refresh the orders list and try again.";
      renderOrders();
      filterSelect.focus();
      return;
    }

    if (updatingOrderIds.has(order.id)) {
      return;
    }

    const nextStatus = control.value;
    if (!validStatusSet.has(nextStatus)) {
      control.value = order.status;
      feedback.dataset.state = "error";
      feedback.textContent = "Choose one of the available order statuses.";
      return;
    }

    updatingOrderIds.add(order.id);
    control.disabled = true;
    feedback.removeAttribute("data-state");
    feedback.textContent = `Saving ${order.id} status…`;

    try {
      const response = await fetch(
        `/api/orders/${encodeURIComponent(order.id)}`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({ status: nextStatus })
        }
      );

      let payload;
      try {
        payload = await response.json();
      } catch {
        throw new Error("Orders API returned invalid JSON.");
      }

      if (!response.ok) {
        const message =
          payload &&
          typeof payload.message === "string" &&
          payload.message.trim()
            ? payload.message
            : `Order status update failed with HTTP ${response.status}.`;
        throw new Error(message);
      }

      if (
        !payload ||
        payload.success !== true ||
        !payload.data ||
        payload.data.id !== order.id ||
        payload.data.status !== nextStatus
      ) {
        throw new Error("Orders API returned an invalid status update.");
      }

      order.status = payload.data.status;
      feedback.removeAttribute("data-state");
      feedback.textContent = `${order.id} status saved as ${order.status}.`;
    } catch (error) {
      feedback.dataset.state = "error";
      feedback.textContent =
        error instanceof Error
          ? error.message
          : "Order status could not be saved. Check your connection and try again.";
    } finally {
      updatingOrderIds.delete(order.id);
      renderOrders();

      const updatedControl = Array.from(
        tableBody.querySelectorAll(".status-control")
      ).find((item) => item.dataset.orderId === order.id);
      if (updatedControl) {
        updatedControl.focus();
      } else {
        filterSelect.focus();
      }
    }
  });

  initializeAddOrder(feedback);
  managementInitialized = true;
}

function getTodayInputValue() {
  const now = new Date();
  const year = String(now.getFullYear());
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function initializeAddOrder(pageFeedback) {
  const openButton = document.querySelector("#add-order-button");
  const dialog = document.querySelector("#add-order-dialog");
  const closeButton = document.querySelector("#close-add-order");
  const cancelButton = document.querySelector("#cancel-add-order");
  const form = document.querySelector("#add-order-form");
  const customerSearchInput = document.querySelector("#new-order-customer");
  const customerIdInput = document.querySelector("#new-order-customer-id");
  const customerSelector = document.querySelector("#new-order-customer-selector");
  const customerClearButton = document.querySelector("#clear-new-order-customer");
  const customerSelected = document.querySelector("#new-order-customer-selected");
  const customerResults = document.querySelector("#new-order-customer-results");
  const productInput = document.querySelector("#new-order-product");
  const amountInput = document.querySelector("#new-order-amount");
  const dateInput = document.querySelector("#new-order-date");
  const statusSelect = document.querySelector("#new-order-status");
  const formFeedback = document.querySelector("#add-order-feedback");
  const submitButton = document.querySelector("#submit-add-order");

  if (
    !(openButton instanceof HTMLButtonElement) ||
    !(dialog instanceof HTMLDialogElement) ||
    !(closeButton instanceof HTMLButtonElement) ||
    !(cancelButton instanceof HTMLButtonElement) ||
    !(form instanceof HTMLFormElement) ||
    !(customerSearchInput instanceof HTMLInputElement) ||
    !(customerIdInput instanceof HTMLInputElement) ||
    !(customerSelector instanceof HTMLElement) ||
    !(customerClearButton instanceof HTMLButtonElement) ||
    !(customerSelected instanceof HTMLElement) ||
    !(customerResults instanceof HTMLUListElement) ||
    !(productInput instanceof HTMLInputElement) ||
    !(amountInput instanceof HTMLInputElement) ||
    !(dateInput instanceof HTMLInputElement) ||
    !(statusSelect instanceof HTMLSelectElement) ||
    !formFeedback ||
    !(submitButton instanceof HTMLButtonElement)
  ) {
    throw new Error("Cannot initialize Add Order: required dialog elements were not found.");
  }

  let isSaving = false;
  let availableCustomers = [];
  let activeCustomerIndex = -1;

  function closeCustomerResults() {
    customerResults.hidden = true;
    customerSearchInput.setAttribute("aria-expanded", "false");
    activeCustomerIndex = -1;
  }

  function showSelectedCustomer(customer) {
    customerIdInput.value = customer.id;
    customerSearchInput.value = customer.name;
    customerSearchInput.removeAttribute("aria-invalid");
    customerClearButton.hidden = false;
    customerSelected.hidden = false;
    customerSelected.replaceChildren();

    const name = document.createElement("strong");
    name.textContent = customer.name;
    const separator = document.createElement("span");
    separator.textContent = " · ";
    const details = document.createElement("span");
    details.textContent = `${customer.id} · ${customer.email}`;
    customerSelected.append(name, separator, details);
  }

  function resetCustomerSelection() {
    customerIdInput.value = "";
    customerSearchInput.value = "";
    customerSearchInput.removeAttribute("aria-invalid");
    customerClearButton.hidden = true;
    customerSelected.hidden = true;
    customerSelected.replaceChildren();
    closeCustomerResults();
  }

  function getMatchingCustomers(query) {
    const normalizedQuery = query.trim().toLowerCase();
    if (!normalizedQuery) {
      return availableCustomers;
    }

    return availableCustomers.filter((customer) =>
      [customer.name, customer.id, customer.email].some((value) =>
        value.toLowerCase().includes(normalizedQuery)
      )
    );
  }

  function setActiveCustomerResult(index) {
    const options = Array.from(
      customerResults.querySelectorAll("[role='option']")
    );
    if (options.length === 0) {
      activeCustomerIndex = -1;
      return;
    }

    activeCustomerIndex =
      (index + options.length) % options.length;
    options.forEach((option, optionIndex) => {
      const isActive = optionIndex === activeCustomerIndex;
      option.classList.toggle("is-active", isActive);
      option.setAttribute("aria-selected", isActive ? "true" : "false");
    });
    customerSearchInput.setAttribute(
      "aria-activedescendant",
      options[activeCustomerIndex].id
    );
    options[activeCustomerIndex].scrollIntoView({ block: "nearest" });
  }

  function renderCustomerResults(query) {
    const matches = getMatchingCustomers(query);
    customerResults.replaceChildren();
    activeCustomerIndex = -1;
    customerSearchInput.removeAttribute("aria-activedescendant");

    if (matches.length === 0) {
      const empty = document.createElement("li");
      empty.className = "customer-selector-empty";
      empty.setAttribute("role", "status");
      empty.textContent =
        availableCustomers.length === 0
          ? "No customers available."
          : "No customers found.";
      customerResults.append(empty);
    } else {
      matches.forEach((customer, index) => {
        const item = document.createElement("li");
        item.setAttribute("role", "presentation");

        const option = document.createElement("button");
        option.type = "button";
        option.className = "customer-selector-option";
        option.id = `new-order-customer-option-${index}`;
        option.setAttribute("role", "option");
        option.setAttribute("aria-selected", "false");

        const name = document.createElement("span");
        name.className = "customer-selector-option-name";
        name.textContent = customer.name;

        const meta = document.createElement("span");
        meta.className = "customer-selector-option-meta";
        meta.textContent = `${customer.id} · ${customer.email}`;

        option.append(name, meta);
        option.addEventListener("mousedown", (event) => {
          event.preventDefault();
        });
        option.addEventListener("click", () => {
          showSelectedCustomer(customer);
          closeCustomerResults();
          formFeedback.textContent = "";
        });
        item.append(option);
        customerResults.append(item);
      });
    }

    customerResults.hidden = false;
    customerSearchInput.setAttribute("aria-expanded", "true");
  }

  function populateCustomerSelector(customerList) {
    availableCustomers = customerList.filter(
      (customer) =>
        customer &&
        typeof customer.id === "string" &&
        typeof customer.name === "string" &&
        typeof customer.email === "string"
    );
  }

  function clearFieldErrors() {
    [customerSearchInput, productInput, amountInput, dateInput, statusSelect].forEach(
      (field) => field.removeAttribute("aria-invalid")
    );
  }

  function closeDialog() {
    if (!isSaving && dialog.open) {
      dialog.close();
    }
  }

  [customerSearchInput, productInput, amountInput, dateInput, statusSelect].forEach(
    (field) => {
      field.addEventListener("input", () => {
        field.removeAttribute("aria-invalid");
        formFeedback.textContent = "";
      });
      field.addEventListener("change", () => {
        field.removeAttribute("aria-invalid");
        formFeedback.textContent = "";
      });
    }
  );

  customerSearchInput.addEventListener("focus", () => {
    renderCustomerResults(customerSearchInput.value);
  });

  customerSearchInput.addEventListener("input", () => {
    if (customerIdInput.value) {
      customerIdInput.value = "";
      customerClearButton.hidden = true;
      customerSelected.hidden = true;
      customerSelected.replaceChildren();
    }
    renderCustomerResults(customerSearchInput.value);
  });

  customerSearchInput.addEventListener("keydown", (event) => {
    const isResultsHidden = customerResults.hidden;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (isResultsHidden) {
        renderCustomerResults(customerSearchInput.value);
      }
      setActiveCustomerResult(
        activeCustomerIndex < 0 ? 0 : activeCustomerIndex + 1
      );
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (isResultsHidden) {
        renderCustomerResults(customerSearchInput.value);
      }
      setActiveCustomerResult(
        activeCustomerIndex < 0
          ? customerResults.querySelectorAll("[role='option']").length - 1
          : activeCustomerIndex - 1
      );
    } else if (event.key === "Enter") {
      if (!customerResults.hidden && activeCustomerIndex >= 0) {
        event.preventDefault();
        const options = customerResults.querySelectorAll("[role='option']");
        options[activeCustomerIndex]?.click();
      } else if (!customerResults.hidden) {
        const matches = getMatchingCustomers(customerSearchInput.value);
        if (matches.length === 1) {
          event.preventDefault();
          showSelectedCustomer(matches[0]);
          closeCustomerResults();
          formFeedback.textContent = "";
        }
      }
    } else if (event.key === "Escape") {
      event.preventDefault();
      closeCustomerResults();
    }
  });

  customerClearButton.addEventListener("click", () => {
    resetCustomerSelection();
    customerSearchInput.focus();
    formFeedback.textContent = "";
  });

  document.addEventListener("click", (event) => {
    if (
      dialog.open &&
      event.target instanceof Node &&
      !customerSelector.contains(event.target)
    ) {
      closeCustomerResults();
    }
  });

  openButton.addEventListener("click", async () => {
    if (isSaving) {
      return;
    }

    form.reset();
    resetCustomerSelection();
    clearFieldErrors();
    formFeedback.textContent = "";
    pageFeedback.textContent = "";
    pageFeedback.removeAttribute("data-state");
    dateInput.value = getTodayInputValue();
    statusSelect.value = "Pending";
    populateCustomerSelector(customers);
    dialog.showModal();

    try {
      const latestCustomers = await loadCustomers();
      populateCustomerSelector(latestCustomers);
      if (latestCustomers.length === 0) {
        formFeedback.textContent = "Add a customer first before creating an order.";
      }
    } catch {
      if (customers.length === 0) {
        formFeedback.textContent = "Could not load customers. Try again shortly.";
      }
    }

    customerSearchInput.focus();
  });

  closeButton.addEventListener("click", closeDialog);
  cancelButton.addEventListener("click", closeDialog);

  dialog.addEventListener("close", () => {
    if (openButton.isConnected) {
      openButton.focus();
    }
  });

  dialog.addEventListener("cancel", (event) => {
    if (isSaving) {
      event.preventDefault();
    }
  });

  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) {
      closeDialog();
    }
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (isSaving) {
      return;
    }

    clearFieldErrors();
    formFeedback.textContent = "";

    const customerId = customerIdInput.value.trim();
    const product = productInput.value.trim();
    const amount = Number(amountInput.value);
    const date = dateInput.value.trim();
    const status = statusSelect.value;

    if (!customerId) {
      customerSearchInput.setAttribute("aria-invalid", "true");
      formFeedback.textContent = "Select an existing customer.";
      customerSearchInput.focus();
      return;
    }

    if (!product) {
      productInput.setAttribute("aria-invalid", "true");
      formFeedback.textContent = "Enter a product name.";
      productInput.focus();
      return;
    }

    if (!Number.isFinite(amount) || amount <= 0) {
      amountInput.setAttribute("aria-invalid", "true");
      formFeedback.textContent = "Enter an order amount greater than zero.";
      amountInput.focus();
      return;
    }

    if (!date) {
      dateInput.setAttribute("aria-invalid", "true");
      formFeedback.textContent = "Choose an order date.";
      dateInput.focus();
      return;
    }

    if (!validStatusSet.has(status)) {
      statusSelect.setAttribute("aria-invalid", "true");
      formFeedback.textContent = "Choose a valid order status.";
      statusSelect.focus();
      return;
    }

    isSaving = true;
    openButton.disabled = true;
    submitButton.disabled = true;
    submitButton.textContent = "Adding…";
    cancelButton.disabled = true;
    closeButton.disabled = true;
    form.setAttribute("aria-busy", "true");

    let createdOrder;
    try {
      createdOrder = await createOrder({
        customerId,
        product,
        amount,
        date,
        status
      });
      await loadOrders();
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Something went wrong while creating the order.";

      if (dialog.open) {
        formFeedback.textContent = message;
      } else {
        pageFeedback.dataset.state = "error";
        pageFeedback.textContent = message;
      }
      return;
    } finally {
      isSaving = false;
      openButton.disabled = false;
      submitButton.disabled = false;
      submitButton.textContent = "Add order";
      cancelButton.disabled = false;
      closeButton.disabled = false;
      form.removeAttribute("aria-busy");
    }

    renderOrders();
    pageFeedback.removeAttribute("data-state");
    pageFeedback.textContent = `Added order ${createdOrder.id} (${createdOrder.product}).`;
    form.reset();
    closeDialog();
  });
}