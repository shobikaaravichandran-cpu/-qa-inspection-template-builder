
require("dotenv").config({
  path: require("path").join(__dirname, ".env")
});

const express = require("express");
const cors = require("cors");
const { connectDB } = require("./config/db");

const authRoutes = require("./routes/authRoutes");
const templateRoutes = require("./routes/templateRoutes");
const inspectionRoutes = require("./routes/inspectionRoutes");
const machineRoutes = require("./routes/machineRoutes");
const instrumentRoutes = require('./routes/instrumentRoutes');

const app = express();
const PORT = 5000;

// Middleware
app.use(cors());
app.use(express.json({ limit: "1mb" }));

app.use((req, res, next) => {
  console.log("Request received:", req.method, req.url);
  next();
});

// API routes
app.use("/api/auth", authRoutes);
app.use("/api/templates", templateRoutes);
app.use("/api/inspections", inspectionRoutes);
app.use("/api/machines", machineRoutes);
app.use('/api/instruments', instrumentRoutes);


// API health check
app.get("/", (req, res) => {
  res.json({
    message: "QA Inspection Template Builder API is running"
  });
});

async function startServer() {
  try {
    await connectDB();

    const server = app.listen(PORT, "127.0.0.1", () => {
      console.log(`Server listening at http://127.0.0.1:${PORT}`);
    });

    server.on("error", (error) => {
      console.error("Server failed to start:", error.message);
    });
  } catch (error) {
    console.error(
      "Server startup failed because the database connection failed:",
      error.message
    );
    process.exit(1);
  }
}

startServer();
