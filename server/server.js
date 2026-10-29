const { connectDB } = require("./config/db");
const express = require("express");
const cors = require("cors");
require("dotenv").config({ path: require("path").join(__dirname, ".env") });

const authRoutes = require("./routes/authRoutes");

const app = express();

// Middleware

app.use(cors());
app.use(express.json());

// Routes
app.use((req, res, next) => {
    console.log("Request received:", req.method, req.url);
    next();
});
app.use("/api/auth", authRoutes);

// Test route
app.get("/", (req, res) => {
    res.json({
        message: "QA Inspection Template Builder API is running"
    });
});


const PORT = 5000;

async function startServer() {
    try {
        await connectDB();

const server = app.listen(PORT, "127.0.0.1", () => {
    console.log(`Server listening at http://127.0.0.1:${PORT}`);
});

server.on("error", (error) => {
    console.error("Server failed to start:", error);
});
    } catch (error) {
        console.error("Server startup failed because the database connection failed.");
        process.exit(1);
    }
}

startServer();
