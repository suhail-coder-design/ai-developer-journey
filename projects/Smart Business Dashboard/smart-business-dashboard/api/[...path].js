const app = require("../server/server");

module.exports = (request, response) => {
  const requestUrl = request.url || "/";

  if (requestUrl !== "/api" && !requestUrl.startsWith("/api/")) {
    request.url = `/api${requestUrl.startsWith("/") ? "" : "/"}${requestUrl}`;
  }

  return app(request, response);
};
