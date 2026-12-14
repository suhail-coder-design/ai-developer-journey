import {
  createCustomer,
  customers,
  deleteCustomer,
  updateCustomer
} from "./customers.js";
import { orders, renderOrders } from "./orders.js";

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

const avatarColors = [
  "avatar-lilac",
  "avatar-blue",
  "avatar-cyan",
  "avatar-rose",
  "avatar-green"
];

let searchQuery = "";
let selectedCustomerId = null;
let managementInitialized = false;

function getInitials(name) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join("")
    .toUpperCase();
}

function getCustomerSummaries() {
  const summaries = new Map(
    customers.map((customer) => [
      customer.id,
      { orderCount: 0, orderValue: 0 }
    ])
  );

  orders.forEach((order) => {
    const summary = summaries.get(order.customerId);
    if (!summary) {
      return;
    }

    summary.orderCount += 1;
    if (order.status !== "Cancelled" && Number.isFinite(order.amount)) {
      summary.orderValue += order.amount;
    }
  });

  return summaries;
}

function createCustomerCell(customer, index) {
  const cell = document.createElement("td");
  const customerCell = document.createElement("span");
  const avatar = document.createElement("span");
  const customerCopy = document.createElement("span");
  const name = document.createElement("span");

  customerCell.className = "customer-cell";
  avatar.className = `customer-avatar ${avatarColors[index % avatarColors.length]}`;
  avatar.setAttribute("aria-hidden", "true");
  avatar.textContent = getInitials(customer.name);
  customerCopy.className = "customer-copy";
  name.className = "customer-name";
  name.textContent = customer.name;

  customerCopy.append(name);
  customerCell.append(avatar, customerCopy);
  cell.append(customerCell);
  return cell;
}

function createCustomerRow(customer, index, summary) {
  const row = document.createElement("tr");
  const customerIdCell = document.createElement("td");
  const customerId = document.createElement("span");
  const emailCell = document.createElement("td");
  const orderCountCell = document.createElement("td");
  const orderValueCell = document.createElement("td");
  const actionCell = document.createElement("td");
  const actions = document.createElement("div");
  const actionButton = document.createElement("button");
  const editButton = document.createElement("button");
  const deleteButton = document.createElement("button");

  customerId.className = "order-id customer-id";
  customerId.textContent = customer.id;
  customerIdCell.append(customerId);

  emailCell.className = "customer-email";
  emailCell.textContent = customer.email;

  orderCountCell.className = "customer-order-count";
  orderCountCell.textContent = String(summary.orderCount);

  orderValueCell.className = "amount-cell";
  orderValueCell.textContent = currencyFormatter.format(summary.orderValue);

  actionButton.className = "customer-order-button";
  actionButton.type = "button";
  actionButton.dataset.customerId = customer.id;
  actionButton.setAttribute("aria-label", `View orders for ${customer.name}`);
  actionButton.textContent = "View orders";

  editButton.className = "customer-order-button customer-edit-button";
  editButton.type = "button";
  editButton.dataset.editCustomerId = customer.id;
  editButton.setAttribute("aria-label", `Edit ${customer.name}`);
  editButton.textContent = "Edit";

  deleteButton.className = "customer-order-button customer-delete-button";
  deleteButton.type = "button";
  deleteButton.dataset.deleteCustomerId = customer.id;
  deleteButton.setAttribute("aria-label", `Delete ${customer.name}`);
  deleteButton.textContent = "Delete";

  actions.className = "customer-actions";
  actions.append(actionButton, editButton, deleteButton);
  actionCell.append(actions);

  row.append(
    customerIdCell,
    createCustomerCell(customer, index),
    emailCell,
    orderCountCell,
    orderValueCell,
    actionCell
  );
  return row;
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

function createStatusCell(statusValue) {
  const statusName = statusValue || "Unknown";
  const cell = document.createElement("td");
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

function createOrderRow(order) {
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
    productCell,
    createDateCell(order.date),
    amountCell,
    createStatusCell(order.status)
  );
  return row;
}

function renderCustomerRows(tableBody, customerList, summaries) {
  const rows = document.createDocumentFragment();

  if (customerList.length === 0) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.className = "orders-empty";
    cell.colSpan = 6;
    cell.textContent =
      customers.length === 0
        ? "No customers yet. Add your first customer to get started."
        : "No customers match your search. Try another name, email, or customer ID.";
    row.append(cell);
    rows.append(row);
  } else {
    customerList.forEach((customer) => {
      rows.append(
        createCustomerRow(
          customer,
          customers.indexOf(customer),
          summaries.get(customer.id)
        )
      );
    });
  }

  tableBody.replaceChildren(rows);
}

function renderCustomerOrderRows(tableBody, customerOrders) {
  const rows = document.createDocumentFragment();

  if (customerOrders.length === 0) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.className = "orders-empty";
    cell.colSpan = 5;
    cell.textContent = "This customer does not have any orders yet.";
    row.append(cell);
    rows.append(row);
  } else {
    customerOrders.forEach((order) => rows.append(createOrderRow(order)));
  }

  tableBody.replaceChildren(rows);
}

export function renderCustomers({ refreshCount = true, refreshDetails = true } = {}) {
  const tableBody = document.querySelector("#customers-table-body");
  const resultCount = document.querySelector("#customers-result-count");
  const listView = document.querySelector("#customers-list-view");
  const detailView = document.querySelector("#customer-orders-detail");

  if (!tableBody || !resultCount || !listView || !detailView) {
    throw new Error("Cannot render Customers Management: required view elements were not found.");
  }

  const summaries = getCustomerSummaries();
  const query = searchQuery.trim().toLowerCase();
  const visibleCustomers = customers.filter((customer) =>
    [customer.id, customer.name, customer.email].some(
      (value) => value.toLowerCase().includes(query)
    )
  );

  renderCustomerRows(tableBody, visibleCustomers, summaries);
  if (refreshCount) {
    resultCount.textContent = `Showing ${visibleCustomers.length} of ${customers.length} customers`;
  }

  if (!refreshDetails) {
    return;
  }

  const selectedCustomer = customers.find(
    (customer) => customer.id === selectedCustomerId
  );

  listView.hidden = Boolean(selectedCustomer);
  detailView.hidden = !selectedCustomer;

  if (!selectedCustomer) {
    selectedCustomerId = null;
    return;
  }

  const title = document.querySelector("#customer-orders-title");
  const summary = document.querySelector("#customer-orders-summary");
  const ordersTableBody = document.querySelector("#customer-orders-table-body");
  const ordersCount = document.querySelector("#customer-orders-count");

  if (!title || !summary || !ordersTableBody || !ordersCount) {
    throw new Error("Cannot render customer orders: required detail elements were not found.");
  }

  const customerOrders = orders.filter(
    (order) => order.customerId === selectedCustomer.id
  );
  title.textContent = `Orders for ${selectedCustomer.name}`;
  summary.textContent = `${selectedCustomer.id} · ${selectedCustomer.email}`;
  ordersCount.textContent = `${customerOrders.length} ${customerOrders.length === 1 ? "order" : "orders"}`;
  renderCustomerOrderRows(ordersTableBody, customerOrders);
}

export function initializeCustomersManagement() {
  if (managementInitialized) {
    return;
  }

  const openCustomerDialog = initializeAddCustomer();

  const searchInput = document.querySelector("#customers-search");
  const tableBody = document.querySelector("#customers-table-body");
  const backButton = document.querySelector("#back-to-customers");

  if (!searchInput || !tableBody || !backButton) {
    throw new Error("Cannot initialize Customers Management: required controls were not found.");
  }

  const openDeleteDialog = initializeDeleteCustomer(searchInput);

  searchInput.addEventListener("input", () => {
    searchQuery = searchInput.value;
    renderCustomers();
  });

  tableBody.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) {
      return;
    }

    const deleteButton = event.target.closest("button[data-delete-customer-id]");
    if (deleteButton instanceof HTMLButtonElement) {
      const customer = customers.find(
        (item) => item.id === deleteButton.dataset.deleteCustomerId
      );
      if (!customer) {
        const pageFeedback = document.querySelector("#customer-action-feedback");
        if (pageFeedback) {
          pageFeedback.dataset.state = "error";
          pageFeedback.textContent =
            "That customer could not be found. Refresh the customer list and try again.";
        }
        return;
      }

      openDeleteDialog(customer, deleteButton);
      return;
    }

    const editButton = event.target.closest("button[data-edit-customer-id]");
    if (editButton instanceof HTMLButtonElement) {
      const customer = customers.find(
        (item) => item.id === editButton.dataset.editCustomerId
      );
      if (!customer) {
        const pageFeedback = document.querySelector("#customer-action-feedback");
        if (pageFeedback) {
          pageFeedback.dataset.state = "error";
          pageFeedback.textContent =
            "That customer could not be found. Refresh the customer list and try again.";
        }
        return;
      }

      openCustomerDialog("edit", customer, editButton);
      return;
    }

    const actionButton = event.target.closest("button[data-customer-id]");
    if (!(actionButton instanceof HTMLButtonElement)) {
      return;
    }

    selectedCustomerId = actionButton.dataset.customerId;
    renderCustomers();
    document.querySelector("#customer-orders-title").focus();
  });

  backButton.addEventListener("click", () => {
    selectedCustomerId = null;
    renderCustomers();
    searchInput.focus();
  });

  managementInitialized = true;
}

function initializeAddCustomer() {
  const openButton = document.querySelector("#add-customer-button");
  const dialog = document.querySelector("#add-customer-dialog");
  const closeButton = document.querySelector("#close-add-customer");
  const cancelButton = document.querySelector("#cancel-add-customer");
  const form = document.querySelector("#add-customer-form");
  const nameInput = document.querySelector("#new-customer-name");
  const emailInput = document.querySelector("#new-customer-email");
  const submitButton = document.querySelector("#submit-add-customer");
  const formFeedback = document.querySelector("#add-customer-feedback");
  const pageFeedback = document.querySelector("#customer-action-feedback");
  const title = document.querySelector("#add-customer-title");
  const description = document.querySelector("#add-customer-description");

  if (
    !openButton ||
    !(dialog instanceof HTMLDialogElement) ||
    !closeButton ||
    !cancelButton ||
    !(form instanceof HTMLFormElement) ||
    !(nameInput instanceof HTMLInputElement) ||
    !(emailInput instanceof HTMLInputElement) ||
    !(submitButton instanceof HTMLButtonElement) ||
    !formFeedback ||
    !pageFeedback ||
    !title ||
    !description
  ) {
    throw new Error("Cannot initialize Add Customer: required form elements were not found.");
  }

  let formMode = "create";
  let editingCustomerId = null;
  let returnFocusTarget = openButton;
  let isSaving = false;

  function closeDialog() {
    if (dialog.open) {
      dialog.close();
    }
  }

  openButton.addEventListener("click", () => {
    openCustomerDialog("create", null, openButton);
  });

  closeButton.addEventListener("click", closeDialog);
  cancelButton.addEventListener("click", closeDialog);
  dialog.addEventListener("close", () => {
    if (returnFocusTarget.isConnected) {
      returnFocusTarget.focus();
    } else {
      openButton.focus();
    }
  });
  dialog.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      closeDialog();
    }
  });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) {
      closeDialog();
    }
  });

  form.addEventListener("input", (event) => {
    if (event.target instanceof HTMLInputElement) {
      event.target.removeAttribute("aria-invalid");
      formFeedback.textContent = "";
    }
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (isSaving) {
      return;
    }
    formFeedback.textContent = "";

    const name = nameInput.value.trim();
    const email = emailInput.value.trim();

    if (!name) {
      nameInput.setAttribute("aria-invalid", "true");
      formFeedback.textContent = "Enter a customer name.";
      nameInput.focus();
      return;
    }

    if (!email) {
      emailInput.setAttribute("aria-invalid", "true");
      formFeedback.textContent = "Enter an email address.";
      emailInput.focus();
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      emailInput.setAttribute("aria-invalid", "true");
      formFeedback.textContent = "Enter a valid email address.";
      emailInput.focus();
      return;
    }

    const requestMode = formMode;
    const requestCustomerId = editingCustomerId;
    const buttonLabel = requestMode === "edit" ? "Save changes" : "Add customer";

    isSaving = true;
    openButton.disabled = true;
    submitButton.disabled = true;
    submitButton.textContent = requestMode === "edit" ? "Saving…" : "Adding…";
    form.setAttribute("aria-busy", "true");

    let customer;
    try {
      customer =
        requestMode === "edit"
          ? await updateCustomer(requestCustomerId, name, email)
          : await createCustomer(name, email);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : requestMode === "edit"
            ? "Something went wrong while updating the customer."
            : "Something went wrong while adding the customer.";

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
      submitButton.textContent = buttonLabel;
      form.removeAttribute("aria-busy");
    }

    if (requestMode === "edit") {
      renderCustomers({ refreshCount: false, refreshDetails: false });
      returnFocusTarget = Array.from(
        document.querySelectorAll("button[data-edit-customer-id]")
      ).find((button) => button.dataset.editCustomerId === requestCustomerId) || openButton;
    } else {
      renderCustomers();
      renderOrders();
    }

    pageFeedback.removeAttribute("data-state");
    pageFeedback.textContent =
      requestMode === "edit"
        ? `Updated customer details for ${customer.name}.`
        : `Added ${customer.name} to customers.`;
    form.reset();
    closeDialog();
  });

  function openCustomerDialog(mode, customer, trigger) {
    if (isSaving) {
      return;
    }

    formMode = mode;
    editingCustomerId = customer ? customer.id : null;
    returnFocusTarget = trigger;
    form.reset();
    formFeedback.textContent = "";
    pageFeedback.textContent = "";
    pageFeedback.removeAttribute("data-state");
    nameInput.removeAttribute("aria-invalid");
    emailInput.removeAttribute("aria-invalid");

    if (customer) {
      title.textContent = "Edit customer";
      description.textContent = "Update this customer’s name and email address.";
      nameInput.value = customer.name;
      emailInput.value = customer.email;
      submitButton.textContent = "Save changes";
    } else {
      title.textContent = "Add customer";
      description.textContent = "Add a person to your customer directory.";
      submitButton.textContent = "Add customer";
    }

    dialog.showModal();
    nameInput.focus();
  }

  return openCustomerDialog;
}

function initializeDeleteCustomer(searchInput) {
  const dialog = document.querySelector("#delete-customer-dialog");
  const closeButton = document.querySelector("#close-delete-customer");
  const cancelButton = document.querySelector("#cancel-delete-customer");
  const confirmButton = document.querySelector("#confirm-delete-customer");
  const customerName = document.querySelector("#delete-customer-name");
  const formFeedback = document.querySelector("#delete-customer-feedback");
  const pageFeedback = document.querySelector("#customer-action-feedback");

  if (
    !(dialog instanceof HTMLDialogElement) ||
    !(closeButton instanceof HTMLButtonElement) ||
    !(cancelButton instanceof HTMLButtonElement) ||
    !(confirmButton instanceof HTMLButtonElement) ||
    !customerName ||
    !formFeedback ||
    !pageFeedback ||
    !(searchInput instanceof HTMLInputElement)
  ) {
    throw new Error("Cannot initialize Delete Customer: required dialog elements were not found.");
  }

  let pendingCustomer = null;
  let returnFocusTarget = searchInput;
  let isDeleting = false;

  function closeDialog() {
    if (!isDeleting && dialog.open) {
      dialog.close();
    }
  }

  closeButton.addEventListener("click", closeDialog);
  cancelButton.addEventListener("click", closeDialog);
  dialog.addEventListener("close", () => {
    pendingCustomer = null;
    if (returnFocusTarget.isConnected) {
      returnFocusTarget.focus();
    } else {
      searchInput.focus();
    }
  });
  dialog.addEventListener("cancel", (event) => {
    if (isDeleting) {
      event.preventDefault();
    }
  });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) {
      closeDialog();
    }
  });

  confirmButton.addEventListener("click", async () => {
    if (isDeleting || !pendingCustomer) {
      return;
    }

    const customerToDelete = pendingCustomer;
    isDeleting = true;
    dialog.setAttribute("aria-busy", "true");
    confirmButton.disabled = true;
    confirmButton.textContent = "Deleting…";
    cancelButton.disabled = true;
    closeButton.disabled = true;
    formFeedback.textContent = "";

    try {
      await deleteCustomer(customerToDelete.id);
    } catch (error) {
      formFeedback.textContent =
        error instanceof Error
          ? error.message
          : "Something went wrong while deleting the customer.";
      isDeleting = false;
      dialog.removeAttribute("aria-busy");
      confirmButton.disabled = false;
      confirmButton.textContent = "Delete customer";
      cancelButton.disabled = false;
      closeButton.disabled = false;
      return;
    }

    isDeleting = false;
    dialog.removeAttribute("aria-busy");
    confirmButton.disabled = false;
    confirmButton.textContent = "Delete customer";
    cancelButton.disabled = false;
    closeButton.disabled = false;

    renderCustomers();
    renderOrders();
    pageFeedback.removeAttribute("data-state");
    pageFeedback.textContent = `Deleted ${customerToDelete.name}.`;
    returnFocusTarget = searchInput;
    dialog.close();
  });

  return (customer, trigger) => {
    if (isDeleting) {
      return;
    }

    pendingCustomer = customer;
    returnFocusTarget = trigger;
    customerName.textContent = customer.name;
    formFeedback.textContent = "";
    pageFeedback.textContent = "";
    pageFeedback.removeAttribute("data-state");
    dialog.showModal();
    confirmButton.focus();
  };
}
