
const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const rateLimit = require("express-rate-limit");

const User = require("../models/User");
const {
  verifyToken,
  requireAdmin,
} = require("../middleware/authMiddleware");

const router = express.Router();

// Limit login and registration attempts to 10 per IP every 15 minutes.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    message: "Too many attempts. Please try again in 15 minutes.",
  },
  handler: (req, res) => {
    console.log("Rate limit reached for:", req.ip);

    return res.status(429).json({
      message: "Too many attempts. Please try again in 15 minutes.",
    });
  },
});

// Create a JWT for an authenticated user.
function createToken(user) {
  if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET is not configured.");
  }

  return jwt.sign(
    {
      userId: user._id.toString(),
      username: user.username,
      role: user.role,
    },
    process.env.JWT_SECRET,
    { expiresIn: "1d" }
  );
}

// Register a new Inspector or Client.
router.post("/register", authLimiter, async (req, res) => {
  try {
    const { username, password, role = "client" } = req.body || {};

    if (
      typeof username !== "string" ||
      typeof password !== "string"
    ) {
      return res.status(400).json({
        message: "Username and password are required.",
      });
    }

    const cleanUsername = username.trim();

    if (cleanUsername.length < 3 || cleanUsername.length > 50) {
      return res.status(400).json({
        message: "Username must be between 3 and 50 characters.",
      });
    }

    if (password.length < 8 || password.length > 72) {
      return res.status(400).json({
        message: "Password must be between 8 and 72 characters.",
      });
    }

    if (!["inspector", "client"].includes(role)) {
      return res.status(400).json({
        message: "Only Inspector and Client accounts can be registered.",
      });
    }

    const existingUser = await User.findOne({
      username: cleanUsername,
    });

    if (existingUser) {
      return res.status(409).json({
        message: "This username is already registered.",
      });
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const user = await User.create({
      username: cleanUsername,
      password: hashedPassword,
      role,
    });

    return res.status(201).json({
      message: "Registration successful.",
      user: {
        id: user._id,
        username: user.username,
        role: user.role,
      },
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        message: "This username is already registered.",
      });
    }

    if (error.name === "ValidationError") {
      return res.status(400).json({
        message: "Invalid registration details.",
      });
    }

    console.error("Registration error:", error.message);

    return res.status(500).json({
      message: "Registration failed. Please try again later.",
    });
  }
});

// Login.
router.post("/login", authLimiter, async (req, res) => {
  try {
    const { username, password } = req.body || {};

    if (
      typeof username !== "string" ||
      typeof password !== "string" ||
      !username.trim() ||
      !password
    ) {
      return res.status(400).json({
        message: "Please enter your username and password.",
      });
    }

    const user = await User.findOne({
      username: username.trim(),
    });

    if (!user) {
      return res.status(401).json({
        message: "Invalid username or password.",
      });
    }

    const passwordMatches = await bcrypt.compare(
      password,
      user.password
    );

    if (!passwordMatches) {
      return res.status(401).json({
        message: "Invalid username or password.",
      });
    }

    const token = createToken(user);

    return res.status(200).json({
      message: "Login successful.",
      token,
      user: {
        id: user._id,
        username: user.username,
        role: user.role,
      },
    });
  } catch (error) {
    console.error("Login error:", error.message);

    return res.status(500).json({
      message: "Login failed. Please try again later.",
    });
  }
});

// Request Admin access.
router.post("/request-admin", verifyToken, async (req, res) => {
  try {
    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({
        message: "User account not found.",
      });
    }

    if (user.role === "admin") {
      return res.status(400).json({
        message: "This account is already an Admin.",
      });
    }

    if (user.adminApprovalStatus === "pending") {
      return res.status(409).json({
        message: "Your Admin access request is already pending.",
      });
    }

    user.adminApprovalStatus = "pending";
    await user.save();

    return res.status(200).json({
      message: "Admin access request submitted for approval.",
    });
  } catch (error) {
    console.error("Admin request error:", error.message);

    return res.status(500).json({
      message: "Could not submit the Admin access request.",
    });
  }
});

// List pending Admin requests.
router.get(
  "/admin-requests",
  verifyToken,
  requireAdmin,
  async (req, res) => {
    try {
      const users = await User.find({
        adminApprovalStatus: "pending",
      }).select("_id username role adminApprovalStatus");

      return res.status(200).json({ requests: users });
    } catch (error) {
      console.error("Fetch Admin requests error:", error.message);

      return res.status(500).json({
        message: "Could not retrieve Admin access requests.",
      });
    }
  }
);

// Approve an Admin request.
router.patch(
  "/approve-admin/:userId",
  verifyToken,
  requireAdmin,
  async (req, res) => {
    try {
      const { userId } = req.params;

      if (!mongoose.isValidObjectId(userId)) {
        return res.status(400).json({
          message: "Invalid user ID.",
        });
      }

      if (userId === req.user._id.toString()) {
        return res.status(403).json({
          message: "You cannot approve your own Admin request.",
        });
      }

      const user = await User.findById(userId);

      if (!user) {
        return res.status(404).json({
          message: "User account not found.",
        });
      }

      if (user.adminApprovalStatus !== "pending") {
        return res.status(409).json({
          message: "This account has no pending Admin request.",
        });
      }

      user.role = "admin";
      user.adminApprovalStatus = "approved";
      await user.save();

      return res.status(200).json({
        message: "Admin access approved successfully.",
        user: {
          id: user._id,
          username: user.username,
          role: user.role,
        },
      });
    } catch (error) {
      console.error("Approve Admin error:", error.message);

      return res.status(500).json({
        message: "Could not approve the Admin request.",
      });
    }
  }
);

module.exports = router;
