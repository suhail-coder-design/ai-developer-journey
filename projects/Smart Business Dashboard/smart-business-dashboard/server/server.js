const express = require("express");
const path = require("path");
const apiRoutes = require("./routes");

const app = express();
const PORT = process.env.PORT || 5000;
const HOST = process.env.NODE_ENV === "production" ? "0.0.0.0" : "127.0.0.1";
const projectRoot = path.join(__dirname, "..");

app.use(express.json());

app.use("/api", apiRoutes);

// Serve only explicit frontend assets and directories with URL prefixes
app.use("/css", express.static(path.join(projectRoot, "css")));
app.use("/js", express.static(path.join(projectRoot, "js")));
app.get("/", (req, res) => {
  res.sendFile(path.join(projectRoot, "index.html"));
});
app.get("/index.html", (req, res) => {
  res.sendFile(path.join(projectRoot, "index.html"));
});

if (require.main === module) {
  app.listen(PORT, HOST, () => {
    console.log(`Smart Business Dashboard API is running at http://${HOST}:${PORT}`);
  });
}

module.exports = app;