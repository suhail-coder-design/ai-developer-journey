import { customers, loadCustomers } from "./customers.js";
import { initializeDashboardControls } from "./dashboard.js";
import {
  initializeOrdersManagement,
  loadOrders,
  orders,
  renderOrders
} from "./orders.js";
import {
  initializeCustomersManagement,
  renderCustomers
} from "./customers-view.js";

function failStartup(message) {
  console.error(message);
  throw new Error(message);
}

function createStartupStatus() {
  const mainContent = document.querySelector("#dashboard");
  const topbar = mainContent && mainContent.querySelector(".topbar");

  if (!mainContent || !topbar) {
    throw new Error("Cannot display dashboard startup status.");
  }

  const status = document.createElement("p");
  status.className = "orders-feedback";
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");
  topbar.insertAdjacentElement("afterend", status);
  return status;
}

function showStartupError(status, error, context) {
  const detail = error instanceof Error ? error.message : String(error);
  status.dataset.state = "error";
  status.setAttribute("role", "alert");
  status.removeAttribute("aria-live");
  status.textContent = `${context} ${detail} Confirm the dashboard server is running, then reload the page.`;
}

function validateStartupData() {
  if (!Array.isArray(customers)) {
    failStartup("Dashboard startup failed: customers must be an array.");
  }

  if (!Array.isArray(orders)) {
    failStartup("Dashboard startup failed: orders must be an array.");
  }

  const customerIds = new Set(
    customers
      .filter((customer) => customer && customer.id != null)
      .map((customer) => customer.id)
  );
  const ordersWithoutCustomers = orders.filter(
    (order) => !order || !customerIds.has(order.customerId)
  );

  if (ordersWithoutCustomers.length > 0) {
    const orderIds = ordersWithoutCustomers
      .map((order) => {
        const orderId = order && order.id ? order.id : "unknown";
        const customerId =
          order && order.customerId != null ? order.customerId : "unknown";
        return `${orderId} (customer ${customerId})`;
      })
      .join(", ");
    failStartup(
      `Dashboard startup failed: these orders reference missing customers: ${orderIds}.`
    );
  }
}

function updateCurrentDate() {
  const dateLabel = document.querySelector("#current-date");
  if (!dateLabel) {
    return;
  }

  dateLabel.textContent = new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric"
  })
    .format(new Date())
    .toUpperCase();
}

function scrollToPageTop() {
  const rootStyle = document.documentElement.style;
  const previousBehavior = rootStyle.scrollBehavior;
  rootStyle.scrollBehavior = "auto";
  window.scrollTo(0, 0);
  rootStyle.scrollBehavior = previousBehavior;
}

function initializeNavigation() {
  const overviewView = document.querySelector("#overview-view");
  const ordersView = document.querySelector("#orders-management");
  const customersView = document.querySelector("#customers-management");
  const topbarViewName = document.querySelector("#topbar-view-name");
  const navigationLinks = Array.from(
    document.querySelectorAll(".sidebar .nav-link[href]")
  );
  const overviewLink = document.querySelector('[data-view-link="overview"]');
  const ordersLink = document.querySelector('[data-view-link="orders"]');
  const customersLink = document.querySelector('[data-view-link="customers"]');

  if (
    !overviewView ||
    !ordersView ||
    !customersView ||
    !topbarViewName ||
    !overviewLink ||
    !ordersLink ||
    !customersLink
  ) {
    throw new Error("Cannot initialize navigation: a required view or link was not found.");
  }

  const managementViews = new Map([
    ["#orders-management", { view: ordersView, link: ordersLink, label: "Orders" }],
    ["#customers-management", { view: customersView, link: customersLink, label: "Customers" }]
  ]);

  function updateNavigation() {
    const currentHash = window.location.hash || "#dashboard";
    const activeView = managementViews.get(currentHash);
    overviewView.hidden = Boolean(activeView);
    ordersView.hidden = !activeView || activeView.view !== ordersView;
    customersView.hidden = !activeView || activeView.view !== customersView;

    if (activeView && activeView.view === customersView) {
      renderCustomers();
    }

    const matchingLink = navigationLinks.find(
      (link) => link.getAttribute("href") === currentHash
    );
    const isSectionLink =
      matchingLink &&
      matchingLink !== ordersLink &&
      matchingLink !== customersLink;
    const activeLink = activeView
      ? activeView.link
      : isSectionLink
        ? matchingLink
        : overviewLink;

    navigationLinks.forEach((link) => {
      const isActive = link === activeLink;
      link.classList.toggle("is-active", isActive);
      if (isActive) {
        link.setAttribute("aria-current", "page");
      } else {
        link.removeAttribute("aria-current");
      }
    });

    const navLabel = activeLink.querySelector("span:not(.nav-count)");
    const pageName = activeView
      ? activeView.label
      : navLabel
        ? navLabel.textContent.trim()
        : "Overview";
    topbarViewName.textContent = pageName;
    document.title = `${pageName} | Northstar`;

    window.requestAnimationFrame(() => {
      if (activeView || currentHash === "#dashboard" || currentHash === "") {
        scrollToPageTop();
      } else {
        const target = document.getElementById(currentHash.slice(1));
        if (target) {
          target.scrollIntoView({ block: "start" });
        }
      }
    });
  }

  function navigateToView(event) {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }

    const destination = event.currentTarget.getAttribute("href");
    if (!destination) {
      return;
    }

    event.preventDefault();
    if (window.location.hash !== destination) {
      window.history.pushState(null, "", destination);
    }
    updateNavigation();
  }

  document
    .querySelectorAll(
      '[data-view-link], a[href="#orders-management"], a[href="#customers-management"]'
    )
    .forEach((link) => link.addEventListener("click", navigateToView));

  window.addEventListener("hashchange", updateNavigation);
  window.addEventListener("popstate", updateNavigation);
  window.addEventListener(
    "load",
    () => {
      if (managementViews.has(window.location.hash)) {
        scrollToPageTop();
      }
    },
    { once: true }
  );
  updateNavigation();
}

function initializeGlobalSearch() {
  const globalSearch = document.querySelector("#global-search");
  const searchFeedback = document.querySelector("#global-search-feedback");

  if (!(globalSearch instanceof HTMLInputElement) || !searchFeedback) {
    throw new Error("Cannot initialize global search: required elements were not found.");
  }

  function applySearch(destination, targetSelector, query) {
    const targetInput = document.querySelector(targetSelector);
    if (!(targetInput instanceof HTMLInputElement)) {
      searchFeedback.textContent = "The selected search view is unavailable.";
      return;
    }

    targetInput.value = query;
    targetInput.dispatchEvent(new Event("input", { bubbles: true }));
    targetInput.focus();
  }

  globalSearch.addEventListener("input", () => {
    searchFeedback.textContent = "";
  });

  globalSearch.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") {
      return;
    }

    const query = globalSearch.value.trim();
    if (!query) {
      return;
    }

    const normalizedQuery = query.toLowerCase();
    const customerMatches = customers.some((customer) =>
      [customer.id, customer.name, customer.email].some((value) =>
        value.toLowerCase().includes(normalizedQuery)
      )
    );
    const orderMatches = orders.some((order) => {
      const customer = customers.find((item) => item.id === order.customerId);
      return [order.id, order.product, customer && customer.name].some(
        (value) =>
          typeof value === "string" &&
          value.toLowerCase().includes(normalizedQuery)
      );
    });

    if (!customerMatches && !orderMatches) {
      searchFeedback.textContent = `No customers or orders match "${query}".`;
      return;
    }

    searchFeedback.textContent = "";
    const destination = customerMatches
      ? "#customers-management"
      : "#orders-management";
    const targetSelector = customerMatches
      ? "#customers-search"
      : "#orders-search";
    const focusSearch = () => applySearch(destination, targetSelector, query);

    if (window.location.hash !== destination) {
      window.location.hash = destination;
      window.requestAnimationFrame(focusSearch);
    } else {
      focusSearch();
    }
  });

  document.addEventListener("keydown", (event) => {
    if (
      (event.ctrlKey || event.metaKey) &&
      event.key.toLowerCase() === "k"
    ) {
      event.preventDefault();
      globalSearch.focus();
      globalSearch.select();
    }
  });
}

async function initializeDashboard() {
  updateCurrentDate();
  const startupStatus = createStartupStatus();
  startupStatus.textContent = "Loading dashboard data…";

  try {
    await Promise.all([loadCustomers(), loadOrders()]);
  } catch (error) {
    console.error("Dashboard startup failed while loading data.", error);
    showStartupError(
      startupStatus,
      error,
      "Dashboard data could not be loaded."
    );
    return;
  }

  try {
    validateStartupData();
    initializeDashboardControls(() => renderOrders());
    initializeOrdersManagement();
    renderOrders();
    initializeCustomersManagement();
    initializeNavigation();
    initializeGlobalSearch();
  } catch (error) {
    console.error("Dashboard startup failed.", error);
    showStartupError(
      startupStatus,
      error,
      "The dashboard could not be initialized."
    );
    return;
  }

  startupStatus.remove();
  console.info("Smart Business Dashboard data loaded successfully.");
  console.info(`Customers: ${customers.length} | Orders: ${orders.length}`);
}

initializeDashboard();