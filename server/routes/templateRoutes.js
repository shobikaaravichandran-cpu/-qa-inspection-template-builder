
const express = require("express");
const mongoose = require("mongoose");
const Template = require("../models/template");
const { verifyToken, requireAdmin } = require("../middleware/authMiddleware");

const router = express.Router();

// All template routes require a valid login.
router.use(verifyToken);

// List templates.
// Admins can see all templates; other roles see published templates only.
router.get("/", async (req, res) => {
  try {
    const filter =
      req.user.role === "admin" ? {} : { status: "published" };

    const templates = await Template.find(filter)
      .sort({ updatedAt: -1 })
      .populate("createdBy", "username")
      .lean();

    return res.json({ templates });
  } catch (error) {
    console.error("List templates error:", error.message);
    return res.status(500).json({ message: "Could not load templates." });
  }
});

// Get one template.
router.get("/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid template ID." });
    }

    const template = await Template.findById(req.params.id)
      .populate("createdBy", "username");

    if (!template) {
      return res.status(404).json({ message: "Template not found." });
    }

    if (req.user.role !== "admin" && template.status !== "published") {
      return res.status(403).json({
        message: "Only published templates are available to your account."
      });
    }

    return res.json({ template });
  } catch (error) {
    console.error("Get template error:", error.message);
    return res.status(500).json({ message: "Could not load template." });
  }
});

// Create a draft template. Admin only.
router.post("/", requireAdmin, async (req, res) => {
  try {
    const {
      name,
      description = "",
      templateCode,
      parameters = []
    } = req.body;

    if (
      typeof name !== "string" ||
      !name.trim() ||
      typeof templateCode !== "string" ||
      !templateCode.trim()
    ) {
      return res.status(400).json({
        message: "Template name and template code are required."
      });
    }

    if (!Array.isArray(parameters)) {
      return res.status(400).json({
        message: "Parameters must be a list."
      });
    }

    const template = await Template.create({
      name: name.trim(),
      description,
      templateCode: templateCode.trim().toUpperCase(),
      parameters,
      status: "draft",
      createdBy: req.user._id,
      updatedBy: req.user._id
    });

    return res.status(201).json({
      message: "Draft template created successfully.",
      template
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        message: "That template code is already in use."
      });
    }

    if (error.name === "ValidationError" || error.name === "CastError") {
      return res.status(400).json({
        message: error.message || "Invalid template data."
      });
    }

    console.error("Create template error:", error.message);
    return res.status(500).json({ message: "Could not create template." });
  }
});

// Update a draft template. Published templates cannot be edited directly.
router.put("/:id", requireAdmin, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid template ID." });
    }

    const template = await Template.findById(req.params.id);

    if (!template) {
      return res.status(404).json({ message: "Template not found." });
    }

    if (template.status !== "draft") {
      return res.status(409).json({
        message: "Only draft templates can be edited. Duplicate the published template first."
      });
    }

    const allowedFields = ["name", "description", "templateCode", "parameters"];

    for (const field of allowedFields) {
      if (Object.prototype.hasOwnProperty.call(req.body, field)) {
        template.set(field, req.body[field]);
      }
    }

    template.updatedBy = req.user._id;
    await template.save();

    return res.json({
      message: "Draft template updated successfully.",
      template
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        message: "That template code is already in use."
      });
    }

    if (error.name === "ValidationError" || error.name === "CastError") {
      return res.status(400).json({ message: error.message });
    }

    console.error("Update template error:", error.message);
    return res.status(500).json({ message: "Could not update template." });
  }
});

// Publish a draft template. Admin only.
router.patch("/:id/publish", requireAdmin, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid template ID." });
    }

    const template = await Template.findById(req.params.id);

    if (!template) {
      return res.status(404).json({ message: "Template not found." });
    }

    if (template.status !== "draft") {
      return res.status(409).json({
        message: "This template is already published."
      });
    }

    if (template.parameters.length === 0) {
      return res.status(400).json({
        message: "Add at least one parameter before publishing."
      });
    }

    template.status = "published";
    template.publishedAt = new Date();
    template.updatedBy = req.user._id;

    await template.save();

    return res.json({
      message: "Template published successfully.",
      template
    });
  } catch (error) {
    if (error.name === "ValidationError" || error.name === "CastError") {
      return res.status(400).json({ message: error.message });
    }

    console.error("Publish template error:", error.message);
    return res.status(500).json({ message: "Could not publish template." });
  }
});

// Duplicate a template into a new draft with a new unique code.
router.post("/:id/duplicate", requireAdmin, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid template ID." });
    }

    const source = await Template.findById(req.params.id).lean();

    if (!source) {
      return res.status(404).json({ message: "Template not found." });
    }

    const suffix = `-COPY-${Date.now().toString(36).toUpperCase()}`;
    const baseCode = source.templateCode.slice(0, 50 - suffix.length);
    const parameters = source.parameters.map(({ _id, ...parameter }) => parameter);

    const duplicate = await Template.create({
      name: `${source.name} (Copy)`.slice(0, 150),
      description: source.description,
      templateCode: `${baseCode}${suffix}`,
      parameters,
      status: "draft",
      version: 1,
      createdBy: req.user._id,
      updatedBy: req.user._id
    });

    return res.status(201).json({
      message: "Template duplicated as a draft.",
      template: duplicate
    });
  } catch (error) {
    console.error("Duplicate template error:", error.message);
    return res.status(500).json({ message: "Could not duplicate template." });
  }
});

// Delete a draft template. Published templates are retained for history.
router.delete("/:id", requireAdmin, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid template ID." });
    }

    const template = await Template.findById(req.params.id);

    if (!template) {
      return res.status(404).json({ message: "Template not found." });
    }

    if (template.status !== "draft") {
      return res.status(409).json({
        message: "Published templates cannot be deleted."
      });
    }

    await template.deleteOne();

    return res.json({ message: "Draft template deleted successfully." });
  } catch (error) {
    console.error("Delete template error:", error.message);
    return res.status(500).json({ message: "Could not delete template." });
  }
});

module.exports = router;

