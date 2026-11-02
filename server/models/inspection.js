
const mongoose = require("mongoose");

// Individual inspection parameter result.
// Numeric fields remain optional so text and OK/NO checks are supported.
const inspectionParameterResultSchema = new mongoose.Schema(
  {
    parameterId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null
    },

    parameterName: {
      type: String,
      required: true,
      trim: true
    },

    categoryName: {
      type: String,
      default: "",
      trim: true
    },

    parameterType: {
      type: String,
      enum: ["number", "range", "text", "alphanumeric", "boolean", "ok-no"],
      default: "number"
    },

    checkingPart: {
      type: String,
      default: ""
    },

    checkingMethod: {
      type: String,
      default: ""
    },

    requirement: {
      type: String,
      default: ""
    },

    unit: {
      type: String,
      default: ""
    },

    nominalValue: {
      type: Number,
      default: null
    },

    lowerTolerance: {
      type: Number,
      default: null,
      min: 0
    },

    upperTolerance: {
      type: Number,
      default: null,
      min: 0
    },

    warningThreshold: {
      type: Number,
      default: 80,
      min: 0,
      max: 100
    },

    // Numeric measurement
    actualValue: {
      type: Number,
      default: null
    },

    // Text or alphanumeric measurement
    actualText: {
      type: String,
      default: ""
    },

    // OK/NO or boolean measurement
    actualBoolean: {
      type: Boolean,
      default: null
    },

    acceptanceCriteria: {
      type: String,
      default: ""
    },

    result: {
      type: String,
      enum: ["pass", "fail", "warning", "pending"],
      required: true,
      default: "pending"
    },

    remarks: {
      type: String,
      default: "",
      trim: true
    },

    imageUrl: {
      type: String,
      default: ""
    }
  },
  { _id: true }
);

// Additional inspection information
const inspectionMetadataSchema = new mongoose.Schema(
  {
    machineNumber: { type: String, default: "" },
    machineName: { type: String, default: "" },
    partNumber: { type: String, default: "" },
    partName: { type: String, default: "" },
    reportType: { type: String, default: "" },
    shift: { type: String, default: "" },
    erpPartNumber: { type: String, default: "" },
    batchNumber: { type: String, default: "" },
    sampleCount: { type: Number, default: 1, min: 1 }
  },
  { _id: false }
);

// Main inspection schema
const inspectionSchema = new mongoose.Schema(
  {
    template: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Template",
      required: true,
      index: true
    },

    templateName: {
      type: String,
      required: true
    },

    templateCode: {
      type: String,
      required: true
    },

    templateVersion: {
      type: Number,
      default: 1
    },

    inspector: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },

    inspectionType: {
      type: String,
      enum: ["setup", "in-process", "general"],
      default: "general",
      index: true
    },

    metadata: {
      type: inspectionMetadataSchema,
      default: () => ({})
    },

    // Retains the existing flat result structure.
    parameters: {
      type: [inspectionParameterResultSchema],
      default: []
    },

    // Category-wise inspection results.
    categories: {
      type: [
        new mongoose.Schema(
          {
            categoryName: {
              type: String,
              required: true
            },
            parameters: {
              type: [inspectionParameterResultSchema],
              default: []
            }
          },
          { _id: true }
        )
      ],
      default: []
    },

    // In-process sample or interval information.
    processDetails: {
      interval: { type: String, default: "" },
      batchNumber: { type: String, default: "" },
      sampleNumber: { type: String, default: "" },
      checkedAt: { type: Date, default: null }
    },

    overallResult: {
      type: String,
      enum: ["pass", "fail", "warning", "pending"],
      required: true,
      default: "pending",
      index: true
    },

    notes: {
      type: String,
      default: "",
      trim: true
    },

    correctiveActions: {
      type: String,
      default: "",
      trim: true
    },

    inspectedAt: {
      type: Date,
      default: Date.now,
      index: true
    }
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.model("Inspection", inspectionSchema);
