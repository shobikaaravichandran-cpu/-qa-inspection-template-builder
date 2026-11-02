
const express = require("express");
const mongoose = require("mongoose");

const Template = require("../models/template");
const { verifyToken, requireAdmin } = require("../middleware/authMiddleware");

const router = express.Router();

router.use(verifyToken);

// Fields accepted by the template API
const TEMPLATE_FIELDS = [
  "name",
  "description",
  "templateCode",
  "partDetails",
  "parameters",
  "categories",
  "inProcessHeaders",
  "inProcessCategories",
  "machineParameters",
  "instrumentCategories"
];

function validateTemplateData(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return "Invalid template data.";
  }

  if (data.name !== undefined &&
      (typeof data.name !== "string" || !data.name.trim())) {
    return "Template name cannot be empty.";
  }

  if (data.templateCode !== undefined &&
      (typeof data.templateCode !== "string" || !data.templateCode.trim())) {
    return "Template code cannot be empty.";
  }

  const arrayFields = [
    "parameters",
    "categories",
    "inProcessHeaders",
    "inProcessCategories",
    "machineParameters",
    "instrumentCategories"
  ];

  for (const field of arrayFields) {
    if (data[field] !== undefined && !Array.isArray(data[field])) {
      return `${field} must be a list.`;
    }
  }

  if (data.partDetails !== undefined &&
      (!data.partDetails ||
       typeof data.partDetails !== "object" ||
       Array.isArray(data.partDetails))) {
    return "Part details must be an object.";
  }

  return null;
}

function getTemplatePayload(body) {
  const payload = {};

  for (const field of TEMPLATE_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(body, field)) {
      payload[field] = body[field];
    }
  }

  if (payload.name !== undefined) {
    payload.name = payload.name.trim();
  }

  if (payload.description !== undefined) {
    payload.description = payload.description.trim();
  }

  if (payload.templateCode !== undefined) {
    payload.templateCode = payload.templateCode.trim().toUpperCase();
  }

  return payload;
}

function getPublishableParameterCount(template) {
  const legacyCount = template.parameters?.length || 0;

  const categoryCount = (template.categories || [])
    .reduce((total, category) => total + (category.parameters?.length || 0), 0);

  const inProcessCount = (template.inProcessCategories || [])
    .reduce((total, category) => total + (category.parameters?.length || 0), 0);

  const machineCount = template.machineParameters?.length || 0;

  const instrumentCount = (template.instrumentCategories || [])
    .reduce((total, category) => total + (category.parameters?.length || 0), 0);

  return legacyCount + categoryCount + inProcessCount + machineCount + instrumentCount;
}

// GET all templates
// Admins see all templates; inspectors see published templates only.
router.get("/", async (req, res) => {
  try {
    const filter = req.user.role === "admin"
      ? {}
      : { status: "published" };

    const templates = await Template.find(filter)
      .sort({ updatedAt: -1 })
      .populate("createdBy", "username")
      .populate("updatedBy", "username")
      .lean();

    return res.json({ templates });
  } catch (error) {
    console.error("List templates error:", error.message);
    return res.status(500).json({
      message: "Could not load templates."
    });
  }
});

// GET one template
router.get("/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        message: "Invalid template ID."
      });
    }

    const template = await Template.findById(req.params.id)
      .populate("createdBy", "username")
      .populate("updatedBy", "username");

    if (!template) {
      return res.status(404).json({
        message: "Template not found."
      });
    }

    if (req.user.role !== "admin" && template.status !== "published") {
      return res.status(403).json({
        message: "Only published templates are available to your account."
      });
    }

    return res.json({ template });
  } catch (error) {
    console.error("Get template error:", error.message);
    return res.status(500).json({
      message: "Could not load template."
    });
  }
});

// CREATE draft template - Admin only
router.post("/", requireAdmin, async (req, res) => {
  try {
    const validationError = validateTemplateData(req.body);

    if (validationError) {
      return res.status(400).json({
        message: validationError
      });
    }

    const payload = getTemplatePayload(req.body);

    if (!payload.name || !payload.templateCode) {
      return res.status(400).json({
        message: "Template name and template code are required."
      });
    }

    const template = await Template.create({
      ...payload,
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
        message: error.message
      });
    }

    console.error("Create template error:", error.message);
    return res.status(500).json({
      message: "Could not create template."
    });
  }
});

// UPDATE draft template - Admin only
router.put("/:id", requireAdmin, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        message: "Invalid template ID."
      });
    }

    const validationError = validateTemplateData(req.body);

    if (validationError) {
      return res.status(400).json({
        message: validationError
      });
    }

    const template = await Template.findById(req.params.id);

    if (!template) {
      return res.status(404).json({
        message: "Template not found."
      });
    }

    if (template.status !== "draft") {
      return res.status(409).json({
        message: "Only draft templates can be edited. Duplicate the published template first."
      });
    }

    const payload = getTemplatePayload(req.body);

    for (const [field, value] of Object.entries(payload)) {
      template.set(field, value);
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
      return res.status(400).json({
        message: error.message
      });
    }

    console.error("Update template error:", error.message);
    return res.status(500).json({
      message: "Could not update template."
    });
  }
});

// PUBLISH template - Admin only
router.patch("/:id/publish", requireAdmin, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        message: "Invalid template ID."
      });
    }

    const template = await Template.findById(req.params.id);

    if (!template) {
      return res.status(404).json({
        message: "Template not found."
      });
    }

    if (template.status !== "draft") {
      return res.status(409).json({
        message: "This template is already published."
      });
    }

    if (getPublishableParameterCount(template) === 0) {
      return res.status(400).json({
        message: "Add at least one inspection parameter before publishing."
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
      return res.status(400).json({
        message: error.message
      });
    }

    console.error("Publish template error:", error.message);
    return res.status(500).json({
      message: "Could not publish template."
    });
  }
});

// DUPLICATE template into a new draft - Admin only
router.post("/:id/duplicate", requireAdmin, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        message: "Invalid template ID."
      });
    }

    const source = await Template.findById(req.params.id).lean();

    if (!source) {
      return res.status(404).json({
        message: "Template not found."
      });
    }

    const suffix = `-COPY-${Date.now().toString(36).toUpperCase()}`;
    const baseCode = source.templateCode.slice(0, 50 - suffix.length);

    const duplicateData = {
      name: `${source.name} (Copy)`.slice(0, 150),
      description: source.description,
      templateCode: `${baseCode}${suffix}`,
      partDetails: source.partDetails,
      parameters: source.parameters || [],
      categories: source.categories || [],
      inProcessHeaders: source.inProcessHeaders || [],
      inProcessCategories: source.inProcessCategories || [],
      machineParameters: source.machineParameters || [],
      instrumentCategories: source.instrumentCategories || [],
      status: "draft",
      version: 1,
      createdBy: req.user._id,
      updatedBy: req.user._id
    };

    const duplicate = await Template.create(duplicateData);

    return res.status(201).json({
      message: "Template duplicated as a draft.",
      template: duplicate
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        message: "Could not generate a unique template code. Try again."
      });
    }

    console.error("Duplicate template error:", error.message);
    return res.status(500).json({
      message: "Could not duplicate template."
    });
  }
});

// DELETE draft template - Admin only
router.delete("/:id", requireAdmin, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        message: "Invalid template ID."
      });
    }

    const template = await Template.findById(req.params.id);

    if (!template) {
      return res.status(404).json({
        message: "Template not found."
      });
    }

    if (template.status !== "draft") {
      return res.status(409).json({
        message: "Published templates cannot be deleted."
      });
    }

    await template.deleteOne();

    return res.json({
      message: "Draft template deleted successfully."
    });
  } catch (error) {
    console.error("Delete template error:", error.message);
    return res.status(500).json({
      message: "Could not delete template."
    });
  }
});

module.exports = router;
