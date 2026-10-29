
const express = require("express");
const mongoose = require("mongoose");

const Template = require("../models/template");
const Inspection = require("../models/inspection");
const { verifyToken } = require("../middleware/authMiddleware");

const router = express.Router();

router.use(verifyToken);

function calculateResult(actualValue, nominalValue, lowerTolerance, upperTolerance, warningThreshold) {
  const lowerLimit = nominalValue - lowerTolerance;
  const upperLimit = nominalValue + upperTolerance;

  if (actualValue < lowerLimit || actualValue > upperLimit) {
    return "fail";
  }

  const allowedDeviation = Math.max(lowerTolerance, upperTolerance);

  // Zero-tolerance parameters pass only when exactly nominal.
  if (allowedDeviation === 0) {
    return actualValue === nominalValue ? "pass" : "fail";
  }

  const deviation = Math.abs(actualValue - nominalValue);
  const deviationPercent = (deviation / allowedDeviation) * 100;

  if (deviationPercent >= warningThreshold && deviation > 0) {
    return "warning";
  }

  return "pass";
}

// Submit a new inspection using a published template.
router.post("/", async (req, res) => {
  try {
    const { templateId, measurements, notes = "" } = req.body;

    if (!mongoose.isValidObjectId(templateId)) {
      return res.status(400).json({ message: "Invalid template ID." });
    }

    if (!Array.isArray(measurements) || measurements.length === 0) {
      return res.status(400).json({
        message: "Provide at least one measurement."
      });
    }

    if (typeof notes !== "string") {
      return res.status(400).json({ message: "Notes must be text." });
    }

    const template = await Template.findById(templateId).lean();

    if (!template) {
      return res.status(404).json({ message: "Template not found." });
    }

    if (template.status !== "published") {
      return res.status(409).json({
        message: "Only published templates can be inspected."
      });
    }

    if (!Array.isArray(template.parameters) || template.parameters.length === 0) {
      return res.status(400).json({
        message: "This template has no inspection parameters."
      });
    }

    // Require exactly one measurement for each template parameter.
    if (measurements.length !== template.parameters.length) {
      return res.status(400).json({
        message: "Submit a measurement for every template parameter."
      });
    }

    const submittedById = new Set();

    for (const measurement of measurements) {
      if (
        !measurement ||
        !mongoose.isValidObjectId(measurement.parameterId) ||
        submittedById.has(String(measurement.parameterId))
      ) {
        return res.status(400).json({
          message: "Each parameter must have one valid, unique parameter ID."
        });
      }

      submittedById.add(String(measurement.parameterId));

      if (
        measurement.actualValue === "" ||
        measurement.actualValue === null ||
        measurement.actualValue === undefined ||
        !Number.isFinite(Number(measurement.actualValue))
      ) {
        return res.status(400).json({
          message: "Every actual measurement must be a valid number."
        });
      }
    }

    const templateParameterIds = template.parameters.map(
      parameter => String(parameter._id)
    );

    if (
      submittedById.size !== templateParameterIds.length ||
      templateParameterIds.some(id => !submittedById.has(id))
    ) {
      return res.status(400).json({
        message: "Measurements do not match the template parameters."
      });
    }

    const results = template.parameters.map(parameter => {
      const measurement = measurements.find(
        item => String(item.parameterId) === String(parameter._id)
      );

      const actualValue = Number(measurement.actualValue);
      const nominalValue = Number(parameter.nominalValue);
      const lowerTolerance = Number(parameter.lowerTolerance);
      const upperTolerance = Number(parameter.upperTolerance);
      const warningThreshold = Number(parameter.warningThreshold ?? 80);

      if (
        !Number.isFinite(nominalValue) ||
        !Number.isFinite(lowerTolerance) ||
        !Number.isFinite(upperTolerance) ||
        !Number.isFinite(warningThreshold) ||
        lowerTolerance < 0 ||
        upperTolerance < 0 ||
        warningThreshold < 0 ||
        warningThreshold > 100
      ) {
        throw new Error(`Invalid tolerance configuration for ${parameter.name}.`);
      }

      return {
        parameterName: parameter.name,
        unit: parameter.unit || "",
        nominalValue,
        lowerTolerance,
        upperTolerance,
        warningThreshold,
        actualValue,
        result: calculateResult(
          actualValue,
          nominalValue,
          lowerTolerance,
          upperTolerance,
          warningThreshold
        ),
        remarks: ""
      };
    });

    const overallResult = results.some(item => item.result === "fail")
      ? "fail"
      : results.some(item => item.result === "warning")
        ? "warning"
        : "pass";

    const inspection = await Inspection.create({
      template: template._id,
      templateName: template.name,
      templateCode: template.templateCode,
      templateVersion: template.version || 1,
      inspector: req.user._id,
      parameters: results,
      overallResult,
      notes: notes.trim()
    });

    return res.status(201).json({
      message: "Inspection submitted successfully.",
      inspection
    });
  } catch (error) {
    if (error.name === "ValidationError" || error.name === "CastError") {
      return res.status(400).json({ message: error.message });
    }

    if (error.message?.startsWith("Invalid tolerance configuration")) {
      return res.status(400).json({ message: error.message });
    }

    console.error("Submit inspection error:", error.message);
    return res.status(500).json({
      message: "Could not submit the inspection."
    });
  }
});

// List inspection history.
// Admins can see all records; other users see their own.
router.get("/", async (req, res) => {
  try {
    const filter = req.user.role === "admin"
      ? {}
      : { inspector: req.user._id };

    const inspections = await Inspection.find(filter)
      .sort({ inspectedAt: -1 })
      .populate("inspector", "username")
      .lean();

    return res.json({ inspections });
  } catch (error) {
    console.error("List inspections error:", error.message);
    return res.status(500).json({
      message: "Could not load inspection history."
    });
  }
});

// Get one inspection record.
router.get("/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid inspection ID." });
    }

    const filter = req.user.role === "admin"
      ? { _id: req.params.id }
      : { _id: req.params.id, inspector: req.user._id };

    const inspection = await Inspection.findOne(filter)
      .populate("inspector", "username")
      .lean();

    if (!inspection) {
      return res.status(404).json({
        message: "Inspection not found."
      });
    }

    return res.json({ inspection });
  } catch (error) {
    console.error("Get inspection error:", error.message);
    return res.status(500).json({
      message: "Could not load inspection."
    });
  }
});

module.exports = router;
