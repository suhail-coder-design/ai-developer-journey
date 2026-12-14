const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD"
});

const shortDateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric"
});

const shortMonthFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  year: "2-digit"
});

const DATE_RANGE_LABELS = {
  today: "Today",
  week: "This week",
  month: "This month",
  "3months": "Last 3 months",
  year: "This year",
  all: "All time"
};

const SALES_CHART_CONFIGS = {
  "7d": {
    subtitle: "Illustrative 7-day revenue and order trend",
    totalLabel: "Illustrative 7-day sales",
    totalValue: "$4,860",
    changeText: "6.4%",
    changePeriod: "compared to prior 7 days",
    yAxisMax: "$1.5k",
    days: 6,
    mode: "days",
    revenuePoints: [24, 31, 28, 42, 38, 54, 49, 63, 58, 72, 68, 79, 86],
    ordersPoints: [18, 22, 20, 29, 27, 36, 33, 44, 41, 49, 47, 55, 61],
    desc: "Illustrative 7-day sales trend showing steady growth in sample revenue and order volume."
  },
  "30d": {
    subtitle: "Illustrative 30-day revenue and order trend",
    totalLabel: "Illustrative 30-day sales",
    totalValue: "$18,420",
    changeText: "9.1%",
    changePeriod: "compared to prior 30 days",
    yAxisMax: "$4.5k",
    days: 29,
    mode: "days",
    revenuePoints: [20, 26, 35, 29, 44, 52, 41, 58, 66, 55, 71, 76, 82],
    ordersPoints: [14, 19, 24, 21, 31, 35, 29, 40, 45, 39, 49, 53, 58],
    desc: "Illustrative 30-day sales trend showing moderate fluctuations and an upward finish."
  },
  "90d": {
    subtitle: "Illustrative 90-day revenue and order trend",
    totalLabel: "Illustrative 90-day sales",
    totalValue: "$48,294",
    changeText: "12.8%",
    changePeriod: "compared to prior 90 days",
    yAxisMax: "$12k",
    days: 89,
    mode: "days",
    revenuePoints: [17, 23, 19, 34, 41, 32, 49, 57, 46, 70, 62, 83, 96],
    ordersPoints: [10, 15, 13, 23, 28, 22, 34, 39, 32, 48, 43, 58, 70],
    desc: "Illustrative 90-day sales trend. Revenue generally rises through the period, with order volume following a similar pattern."
  },
  "12m": {
    subtitle: "Illustrative 12-month revenue and order trend",
    totalLabel: "Illustrative 12-month sales",
    totalValue: "$184,960",
    changeText: "18.5%",
    changePeriod: "compared to prior 12 months",
    yAxisMax: "$25k",
    months: 11,
    mode: "months",
    revenuePoints: [16, 22, 29, 27, 38, 46, 51, 48, 64, 71, 77, 88, 94],
    ordersPoints: [11, 15, 20, 19, 27, 32, 36, 34, 45, 51, 56, 63, 68],
    desc: "Illustrative 12-month sales trend showing sustained annual growth across sample revenue and orders."
  }
};

let selectedDateRange = "all";
let selectedChartRange = "90d";
let controlsInitialized = false;

function updateText(selector, value) {
  const element = document.querySelector(selector);
  if (element) {
    element.textContent = value;
  }
}

export function getSelectedDateRange() {
  return selectedDateRange;
}

export function getDateRangeLabel(range = selectedDateRange) {
  return DATE_RANGE_LABELS[range] || DATE_RANGE_LABELS.all;
}

function getDateRangeStart(range, now = new Date()) {
  const year = now.getFullYear();
  const month = now.getMonth();
  const day = now.getDate();

  switch (range) {
    case "today":
      return new Date(year, month, day, 0, 0, 0, 0);
    case "week":
      return new Date(year, month, day - now.getDay(), 0, 0, 0, 0);
    case "month":
      return new Date(year, month, 1, 0, 0, 0, 0);
    case "3months":
      return new Date(year, month - 3, day, 0, 0, 0, 0);
    case "year":
      return new Date(year, 0, 1, 0, 0, 0, 0);
    case "all":
    default:
      return null;
  }
}

export function filterOrdersByDateRange(
  orderList,
  range = selectedDateRange,
  now = new Date()
) {
  if (!Array.isArray(orderList)) {
    return [];
  }

  const start = getDateRangeStart(range, now);
  if (!start) {
    return orderList;
  }

  const end = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    23,
    59,
    59,
    999
  );

  return orderList.filter((order) => {
    if (!order || typeof order.date !== "string") {
      return false;
    }

    const orderedAt = new Date(order.date);
    if (Number.isNaN(orderedAt.getTime())) {
      return false;
    }

    return orderedAt >= start && orderedAt <= end;
  });
}

export function renderDashboardMetrics(customerList, orderList) {
  const filteredOrders = filterOrdersByDateRange(orderList, selectedDateRange);
  const rangeLabel = getDateRangeLabel(selectedDateRange);

  const revenueCents = filteredOrders.reduce((total, order) => {
    if (
      !order ||
      order.status === "Cancelled" ||
      !Number.isFinite(order.amount)
    ) {
      return total;
    }

    return total + Math.round(order.amount * 100);
  }, 0);

  const customerCount =
    selectedDateRange === "all"
      ? customerList.length
      : new Set(
          filteredOrders
            .map((order) => order && order.customerId)
            .filter((id) => id != null)
        ).size;

  updateText("#overview-revenue-value", currencyFormatter.format(revenueCents / 100));
  updateText("#overview-orders-value", String(filteredOrders.length));
  updateText("#overview-customers-value", String(customerCount));
  updateText("#orders-nav-count", String(orderList.length));

  if (selectedDateRange === "all") {
    updateText("#overview-revenue-foot", "All time · excludes cancelled");
    updateText("#overview-orders-foot", "All time · live orders");
    updateText("#overview-customers-foot", "All time · live customers");
  } else if (filteredOrders.length === 0) {
    updateText("#overview-revenue-foot", `No orders in ${rangeLabel}`);
    updateText("#overview-orders-foot", `No orders in ${rangeLabel}`);
    updateText("#overview-customers-foot", `No orders in ${rangeLabel}`);
  } else {
    const orderWord = filteredOrders.length === 1 ? "order" : "orders";
    updateText("#overview-revenue-foot", `${filteredOrders.length} ${orderWord} · excludes cancelled`);
    updateText("#overview-orders-foot", `${filteredOrders.length} ${orderWord} in ${rangeLabel}`);
    updateText("#overview-customers-foot", `Active in ${rangeLabel}`);
  }
}

function buildAxisDates(config, now = new Date()) {
  const labels = [];
  const tickCount = 6;

  if (config.mode === "months") {
    for (let i = 0; i < tickCount; i += 1) {
      const offsetMonths = Math.round((config.months * i) / (tickCount - 1));
      const date = new Date(
        now.getFullYear(),
        now.getMonth() - config.months + offsetMonths,
        1
      );
      labels.push(shortMonthFormatter.format(date));
    }
    return labels;
  }

  for (let i = 0; i < tickCount; i += 1) {
    const offsetDays = Math.round((config.days * i) / (tickCount - 1));
    const date = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - config.days + offsetDays
    );
    labels.push(shortDateFormatter.format(date));
  }

  return labels;
}

function toChartCoordinates(values) {
  const width = 900;
  const topY = 22;
  const bottomY = 246;
  const usableHeight = bottomY - topY;
  const stepX = width / (values.length - 1);

  return values.map((value, index) => ({
    x: Math.round(index * stepX),
    y: Math.round(bottomY - (value / 100) * usableHeight)
  }));
}

function buildSmoothLinePath(points) {
  if (points.length === 0) {
    return "";
  }

  let path = `M${points[0].x} ${points[0].y}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[Math.max(i - 1, 0)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(i + 2, points.length - 1)];

    const cp1x = Math.round(p1.x + (p2.x - p0.x) / 6);
    const cp1y = Math.round(p1.y + (p2.y - p0.y) / 6);
    const cp2x = Math.round(p2.x - (p3.x - p1.x) / 6);
    const cp2y = Math.round(p2.y - (p3.y - p1.y) / 6);

    path += ` C${cp1x} ${cp1y} ${cp2x} ${cp2y} ${p2.x} ${p2.y}`;
  }

  return path;
}

export function selectSalesRange(rangeKey) {
  const config = SALES_CHART_CONFIGS[rangeKey] || SALES_CHART_CONFIGS["90d"];
  selectedChartRange = SALES_CHART_CONFIGS[rangeKey] ? rangeKey : "90d";

  document.querySelectorAll(".chart-range .range-option").forEach((button) => {
    const isActive = button.dataset.range === selectedChartRange;
    button.classList.toggle("is-selected", isActive);
    button.setAttribute("aria-pressed", String(isActive));
  });

  updateText("#sales-subtitle", config.subtitle);
  updateText("#sales-total-label", config.totalLabel);
  updateText("#sales-total-value", config.totalValue);
  updateText("#sales-change-text", config.changeText);
  updateText("#sales-change-period", config.changePeriod);
  updateText("#sales-yaxis-max", config.yAxisMax);
  updateText("#sales-chart-desc", config.desc);

  const axisLabels = document.querySelectorAll("#sales-axis-labels text");
  const xLabels = buildAxisDates(config);
  xLabels.forEach((label, index) => {
    if (axisLabels[index]) {
      axisLabels[index].textContent = label;
    }
  });

  const revenueCoords = toChartCoordinates(config.revenuePoints);
  const ordersCoords = toChartCoordinates(config.ordersPoints);
  const revenueLinePath = buildSmoothLinePath(revenueCoords);
  const ordersLinePath = buildSmoothLinePath(ordersCoords);

  const areaPath = document.querySelector("#sales-chart-area");
  const revenuePath = document.querySelector("#sales-chart-revenue");
  const ordersPath = document.querySelector("#sales-chart-orders");
  if (areaPath) {
    areaPath.setAttribute("d", `${revenueLinePath}V246H0Z`);
  }
  if (revenuePath) {
    revenuePath.setAttribute("d", revenueLinePath);
  }
  if (ordersPath) {
    ordersPath.setAttribute("d", ordersLinePath);
  }

  const markerRev1 = document.querySelector("#sales-marker-rev-1");
  const markerRev2 = document.querySelector("#sales-marker-rev-2");
  const markerOrd1 = document.querySelector("#sales-marker-ord-1");
  const midIndex = 7;
  const lastIndex = revenueCoords.length - 1;

  if (markerRev1 && revenueCoords[midIndex]) {
    markerRev1.setAttribute("cx", String(revenueCoords[midIndex].x));
    markerRev1.setAttribute("cy", String(revenueCoords[midIndex].y));
  }
  if (markerRev2 && revenueCoords[lastIndex]) {
    markerRev2.setAttribute("cx", String(revenueCoords[lastIndex].x));
    markerRev2.setAttribute("cy", String(revenueCoords[lastIndex].y));
  }
  if (markerOrd1 && ordersCoords[midIndex]) {
    markerOrd1.setAttribute("cx", String(ordersCoords[midIndex].x));
    markerOrd1.setAttribute("cy", String(ordersCoords[midIndex].y));
  }
}

export function initializeDashboardControls(onDateRangeChange) {
  if (controlsInitialized) {
    return;
  }

  const dateSelect = document.querySelector("#overview-date-range");
  if (dateSelect instanceof HTMLSelectElement) {
    if (DATE_RANGE_LABELS[dateSelect.value]) {
      selectedDateRange = dateSelect.value;
    }

    dateSelect.addEventListener("change", () => {
      selectedDateRange = DATE_RANGE_LABELS[dateSelect.value]
        ? dateSelect.value
        : "all";
      if (typeof onDateRangeChange === "function") {
        onDateRangeChange();
      }
    });
  }

  const chartRangeGroup = document.querySelector(".chart-range");
  if (chartRangeGroup) {
    chartRangeGroup.addEventListener("click", (event) => {
      const target = event.target;
      if (!(target instanceof Element)) {
        return;
      }

      const button = target.closest(".range-option[data-range]");
      if (!(button instanceof HTMLButtonElement)) {
        return;
      }

      selectSalesRange(button.dataset.range);
    });
  }

  selectSalesRange(selectedChartRange);
  controlsInitialized = true;
}
