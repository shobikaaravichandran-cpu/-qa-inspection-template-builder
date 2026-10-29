
const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { verifyToken, requireAdmin } = require("../middleware/authMiddleware");

const router = express.Router();

function createToken(user) {
  if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET is not configured.");
  }

  return jwt.sign(
    {
      userId: user._id.toString(),
      username: user.username,
      role: user.role
    },
    process.env.JWT_SECRET,
    { expiresIn: "1d" }
  );
}

// Public registration: Inspector and Client only.
router.post("/register", async (req, res) => {
  try {
    const username =
      typeof req.body.username === "string"
        ? req.body.username.trim()
        : "";
    const password =
      typeof req.body.password === "string" ? req.body.password : "";
    const role = req.body.role || "client";

    if (!username || !password) {
      return res.status(400).json({
        message: "Username and password are required."
      });
    }

    if (username.length < 3 || username.length > 50) {
      return res.status(400).json({
        message: "Username must be between 3 and 50 characters."
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        message: "Password must contain at least 8 characters."
      });
    }

    if (!["inspector", "client"].includes(role)) {
      return res.status(403).json({
        message: "Admin accounts require approval from an existing Admin."
      });
    }

    const existingUser = await User.findOne({ username });

    if (existingUser) {
      return res.status(409).json({
        message: "That username is already registered."
      });
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const user = await User.create({
      username,
      password: hashedPassword,
      role
    });

    return res.status(201).json({
      message: "Account created successfully. You can now sign in.",
      user: { username: user.username, role: user.role }
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        message: "That username is already registered."
      });
    }

    console.error("Registration error:", error.message);
    return res.status(500).json({
      message: "Could not create the account."
    });
  }
});

// Submit an Admin access request while signed in.
// The account remains in its existing role until approved.
router.post("/request-admin", verifyToken, async (req, res) => {
  try {
    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({ message: "User not found." });
    }

    if (user.role === "admin") {
      return res.status(400).json({
        message: "This account is already an Admin."
      });
    }

    user.adminApprovalStatus = "pending";
    await user.save();

    return res.json({
      message: "Admin access request submitted for approval."
    });
  } catch (error) {
    console.error("Admin request error:", error.message);
    return res.status(500).json({
      message: "Could not submit the Admin request."
    });
  }
});

// Existing Admin reviews pending requests.
router.get(
  "/admin-requests",
  verifyToken,
  requireAdmin,
  async (req, res) => {
    try {
      const requests = await User.find({
        adminApprovalStatus: "pending"
      }).select("_id username role createdAt");

      return res.json({ requests });
    } catch (error) {
      console.error("Request listing error:", error.message);
      return res.status(500).json({
        message: "Could not load Admin requests."
      });
    }
  }
);

// Existing Admin approves a request.
router.patch(
  "/approve-admin/:userId",
  verifyToken,
  requireAdmin,
  async (req, res) => {
    try {
      const user = await User.findById(req.params.userId);

      if (!user) {
        return res.status(404).json({ message: "User not found." });
      }

      if (user._id.toString() === req.user._id.toString()) {
        return res.status(400).json({
          message: "You cannot approve your own Admin request."
        });
      }

      if (user.adminApprovalStatus !== "pending") {
        return res.status(400).json({
          message: "This user has no pending Admin request."
        });
      }

      user.role = "admin";
      user.adminApprovalStatus = "approved";
      await user.save();

      return res.json({
        message: "Admin access approved successfully.",
        user: { username: user.username, role: user.role }
      });
    } catch (error) {
      console.error("Admin approval error:", error.message);
      return res.status(500).json({
        message: "Could not approve this Admin request."
      });
    }
  }
);

// Login for Admin, Inspector, and Client.
router.post("/login", async (req, res) => {
  try {
    const username =
      typeof req.body.username === "string"
        ? req.body.username.trim()
        : "";
    const password =
      typeof req.body.password === "string" ? req.body.password : "";

    if (!username || !password) {
      return res.status(400).json({
        message: "Username and password are required."
      });
    }

    const user = await User.findOne({ username });

    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({
        message: "Invalid username or password."
      });
    }

    const token = createToken(user);

    return res.json({
      message: "Login successful.",
      token,
      user: { username: user.username, role: user.role }
    });
  } catch (error) {
    console.error("Login error:", error.message);
    return res.status(500).json({
      message: "Login failed because of a server error."
    });
  }
});

module.exports = router;


