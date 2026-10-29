
const jwt = require("jsonwebtoken");
const User = require("../models/User");

// Verify the login token and confirm the user still exists in MongoDB.
async function verifyToken(req, res, next) {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        message: "Authentication required. Please sign in."
      });
    }

    const token = authHeader.split(" ")[1];

    if (!process.env.JWT_SECRET) {
      return res.status(500).json({
        message: "Server authentication is not configured."
      });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const user = await User.findById(decoded.userId).select(
      "_id username role"
    );

    if (!user) {
      return res.status(401).json({
        message: "User account not found."
      });
    }

    req.user = user;
    next();
  } catch (error) {
    return res.status(401).json({
      message: "Invalid or expired login session. Please sign in again."
    });
  }
}

// Allow only users whose current database role is Admin.
function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== "admin") {
    return res.status(403).json({
      message: "Only an existing Admin can approve Admin accounts."
    });
  }

  next();
}

module.exports = {
  verifyToken,
  requireAdmin
};
