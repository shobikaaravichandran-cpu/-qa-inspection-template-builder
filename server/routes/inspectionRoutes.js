
const express = require("express");
const mongoose = require("mongoose");

const Template = require("../models/template");
const Inspection = require("../models/inspection");
const { verifyToken } = require("../middleware/authMiddleware");

const router = express.Router();

router.use(verifyToken);

const VALID_TYPES = [
  "number",
  "range",
  "text",
  "alphanumeric",
  "boolean",
  "ok-no"
];

function calculateNumericResult(
  actualValue,
  nominalValue,
  lowerTolerance,
  upperTolerance,
  warningThreshold = 80
) {
  const lowerLimit = nominalValue - lowerTolerance;
  const upperLimit = nominalValue + upperTolerance;

  if (actualValue < lowerLimit || actualValue > upperLimit) {
    return "fail";
  }

  const allowedDeviation = Math.max(lowerTolerance, upperTolerance);

  if (allowedDeviation === 0) {
    return actualValue === nominalValue ? "pass" : "fail";
  }

  const deviation = Math.abs(actualValue - nominalValue);
  const deviationPercent = (deviation / allowedDeviation) * 100;

  return deviationPercent >= warningThreshold && deviation > 0
    ? "warning"
    : "pass";
}

function calculateOverallResult(results) {
  if (results.some(item => item.result === "fail")) return "fail";
  if (results.some(item => item.result === "warning")) return "warning";
  if (results.some(item => item.result === "pending")) return "pending";
  return "pass";
}

function validateNumericConfiguration(parameter) {
  const nominal = Number(parameter.nominalValue);
  const lower = Number(parameter.lowerTolerance);
  const upper = Number(parameter.upperTolerance);
  const warning = Number(parameter.warningThreshold ?? 80);

  if (
    !Number.isFinite(nominal) ||
    !Number.isFinite(lower) ||
    !Number.isFinite(upper) ||
    !Number.isFinite(warning) ||
    lower < 0 ||
    upper < 0 ||
    warning < 0 ||
    warning > 100
  ) {
    throw new Error(
      `Invalid numeric configuration for ${parameter.name}.`
    );
  }

  return { nominal, lower, upper, warning };
}

function evaluateParameter(parameter, measurement, categoryName = "") {
  const type = parameter.parameterType || "number";

  if (!VALID_TYPES.includes(type)) {
    throw new Error(`Unsupported parameter type for ${parameter.name}.`);
  }

  const result = {
    parameterId: parameter._id || null,
    parameterName: parameter.name,
    categoryName,
    parameterType: type,
    checkingPart: parameter.checkingPart || "",
    checkingMethod: parameter.checkingMethod || "",
    requirement: parameter.requirement || "",
    unit: parameter.unit || "",
    nominalValue: null,
    lowerTolerance: null,
    upperTolerance: null,
    warningThreshold: Number(parameter.warningThreshold ?? 80),
    actualValue: null,
    actualText: "",
    actualBoolean: null,
    acceptanceCriteria: parameter.acceptanceCriteria || "",
    result: "pending",
    remarks: measurement.remarks || "",
    imageUrl: parameter.imageUrl || ""
  };

  if (type === "number" || type === "range") {
    const actual = measurement.actualValue;

    if (
      actual === "" ||
      actual === null ||
      actual === undefined ||
      !Number.isFinite(Number(actual))
    ) {
      throw new Error(`Enter a valid numeric value for ${parameter.name}.`);
    }

    const config = validateNumericConfiguration(parameter);
    const actualNumber = Number(actual);

    result.nominalValue = config.nominal;
    result.lowerTolerance = config.lower;
    result.upperTolerance = config.upper;
    result.warningThreshold = config.warning;
    result.actualValue = actualNumber;

    result.result = calculateNumericResult(
      actualNumber,
      config.nominal,
      config.lower,
      config.upper,
      config.warning
    );
  } else if (type === "text" || type === "alphanumeric") {
    if (
      measurement.actualText === undefined ||
      measurement.actualText === null ||
      String(measurement.actualText).trim() === ""
    ) {
      throw new Error(`Enter a value for ${parameter.name}.`);
    }

    result.actualText = String(measurement.actualText).trim();

    const criteria = String(parameter.acceptanceCriteria || "").trim();

    if (criteria) {
      result.result =
        result.actualText.toLowerCase() === criteria.toLowerCase()
          ? "pass"
          : "fail";
    } else {
      result.result = "pass";
    }
  } else if (type === "boolean" || type === "ok-no") {
    let actualBoolean = measurement.actualBoolean;

    if (actualBoolean === undefined && measurement.actualText !== undefined) {
      const text = String(measurement.actualText).toLowerCase();

      if (["ok", "yes", "true"].includes(text)) actualBoolean = true;
      if (["no", "not ok", "false"].includes(text)) actualBoolean = false;
    }

    if (typeof actualBoolean !== "boolean") {
      throw new Error(`Select OK or NO for ${parameter.name}.`);
    }

    result.actualBoolean = actualBoolean;

    const criteria = String(
      parameter.acceptanceCriteria || "OK"
    ).trim().toLowerCase();

    const expectedOk = !["no", "false", "not ok"].includes(criteria);

    result.result = actualBoolean === expectedOk ? "pass" : "fail";
  }

  return result;
}

function validateMeasurementIds(parameters, measurements) {
  if (!Array.isArray(measurements)) {
    throw new Error("Measurements must be a list.");
  }

  const submitted = new Map();

  for (const measurement of measurements) {
    if (
      !measurement ||
      !mongoose.isValidObjectId(measurement.parameterId)
    ) {
      throw new Error("Each measurement must have a valid parameter ID.");
    }

    const id = String(measurement.parameterId);

    if (submitted.has(id)) {
      throw new Error("Duplicate parameter measurement received.");
    }

    submitted.set(id, measurement);
  }

  if (submitted.size !== parameters.length) {
    throw new Error("Submit one measurement for every required parameter.");
  }

  for (const parameter of parameters) {
    if (!submitted.has(String(parameter._id))) {
      throw new Error(`Missing measurement for ${parameter.name}.`);
    }
  }

  return submitted;
}

// Submit an inspection using a published template.
router.post("/", async (req, res) => {
  try {
    const {
      templateId,
      measurements,
      categories: submittedCategories,
      notes = "",
      correctiveActions = "",
      inspectionType = "general",
      metadata = {},
      processDetails = {}
    } = req.body;

    if (!mongoose.isValidObjectId(templateId)) {
      return res.status(400).json({
        message: "Invalid template ID."
      });
    }

    if (!["setup", "in-process", "general"].includes(inspectionType)) {
      return res.status(400).json({
        message: "Invalid inspection type."
      });
    }

    if (
      typeof notes !== "string" ||
      typeof correctiveActions !== "string"
    ) {
      return res.status(400).json({
        message: "Notes and corrective actions must be text."
      });
    }

    if (
      !metadata ||
      typeof metadata !== "object" ||
      Array.isArray(metadata) ||
      !processDetails ||
      typeof processDetails !== "object" ||
      Array.isArray(processDetails)
    ) {
      return res.status(400).json({
        message: "Invalid inspection metadata."
      });
    }

    const template = await Template.findById(templateId).lean();

    if (!template) {
      return res.status(404).json({
        message: "Template not found."
      });
    }

    if (template.status !== "published") {
      return res.status(409).json({
        message: "Only published templates can be inspected."
      });
    }

    const hasLegacyParameters =
      Array.isArray(template.parameters) &&
      template.parameters.length > 0;

    const hasCategories =
      Array.isArray(template.categories) &&
      template.categories.length > 0;

    if (!hasLegacyParameters && !hasCategories) {
      return res.status(400).json({
        message: "This template has no inspection parameters."
      });
    }

    const savedResults = [];
    const savedCategories = [];

    // Preserve the existing flat numeric submission format.
    if (hasLegacyParameters) {
      const submittedMap = validateMeasurementIds(
        template.parameters,
        measurements
      );

      for (const parameter of template.parameters) {
        const measurement = submittedMap.get(String(parameter._id));

        savedResults.push(
          evaluateParameter(parameter, measurement)
        );
      }
    }

    // New category-wise submission format:
    // categories: [{ categoryId, parameters: [{ parameterId, actualValue, actualText, actualBoolean, remarks }] }]
    if (hasCategories) {
      if (!Array.isArray(submittedCategories)) {
        return res.status(400).json({
          message: "Submit inspection results for every template category."
        });
      }

      if (submittedCategories.length !== template.categories.length) {
        return res.status(400).json({
          message: "Submitted categories do not match the template."
        });
      }

      const submittedCategoryMap = new Map();

      for (const category of submittedCategories) {
        if (
          !category ||
          !mongoose.isValidObjectId(category.categoryId) ||
          submittedCategoryMap.has(String(category.categoryId))
        ) {
          return res.status(400).json({
            message: "Each category must have one valid, unique ID."
          });
        }

        submittedCategoryMap.set(
          String(category.categoryId),
          category
        );
      }

      for (const category of template.categories) {
        const submittedCategory = submittedCategoryMap.get(
          String(category._id)
        );

        if (!submittedCategory) {
          return res.status(400).json({
            message: `Missing category: ${category.name}.`
          });
        }

        const submittedMap = validateMeasurementIds(
          category.parameters,
          submittedCategory.parameters
        );

        const categoryResults = category.parameters.map(parameter => {
          const measurement = submittedMap.get(String(parameter._id));

          return evaluateParameter(
            parameter,
            measurement,
            category.name
          );
        });

        savedCategories.push({
          categoryName: category.name,
          parameters: categoryResults
        });
      }
    }

    const allResults = [
      ...savedResults,
      ...savedCategories.flatMap(category => category.parameters)
    ];

    if (allResults.length === 0) {
      return res.status(400).json({
        message: "No inspection measurements were submitted."
      });
    }

    const overallResult = calculateOverallResult(allResults);

    const inspection = await Inspection.create({
      template: template._id,
      templateName: template.name,
      templateCode: template.templateCode,
      templateVersion: template.version || 1,
      inspector: req.user._id,
      inspectionType,
      metadata: {
        machineNumber: String(metadata.machineNumber || ""),
        machineName: String(metadata.machineName || ""),
        partNumber: String(metadata.partNumber || ""),
        partName: String(metadata.partName || ""),
        reportType: String(metadata.reportType || ""),
        shift: String(metadata.shift || ""),
        erpPartNumber: String(metadata.erpPartNumber || ""),
        batchNumber: String(metadata.batchNumber || ""),
        sampleCount: Math.max(1, Number(metadata.sampleCount) || 1)
      },
      parameters: savedResults,
      categories: savedCategories,
      processDetails: {
        interval: String(processDetails.interval || ""),
        batchNumber: String(processDetails.batchNumber || ""),
        sampleNumber: String(processDetails.sampleNumber || ""),
        checkedAt: processDetails.checkedAt
          ? new Date(processDetails.checkedAt)
          : null
      },
      overallResult,
      notes: notes.trim(),
      correctiveActions: correctiveActions.trim()
    });

    return res.status(201).json({
      message: "Inspection submitted successfully.",
      inspection
    });
  } catch (error) {
    if (
      error.name === "ValidationError" ||
      error.name === "CastError" ||
      error.message.startsWith("Enter ") ||
      error.message.startsWith("Submit ") ||
      error.message.startsWith("Missing ") ||
      error.message.startsWith("Duplicate ") ||
      error.message.startsWith("Each ") ||
      error.message.startsWith("Invalid numeric") ||
      error.message.startsWith("Unsupported ")
    ) {
      return res.status(400).json({
        message: error.message
      });
    }

    console.error("Submit inspection error:", error.message);

    return res.status(500).json({
      message: "Could not submit the inspection."
    });
  }
});

// List inspection history.
// Admins see all records; other users see their own.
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
      return res.status(400).json({
        message: "Invalid inspection ID."
      });
    }

    const filter = req.user.role === "admin"
      ? { _id: req.params.id }
      : {
          _id: req.params.id,
          inspector: req.user._id
        };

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
