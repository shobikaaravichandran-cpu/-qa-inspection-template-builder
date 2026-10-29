
const mongoose = require("mongoose");

const inspectionParameterResultSchema = new mongoose.Schema(
  {
    parameterName: {
      type: String,
      required: true,
      trim: true
    },
    unit: {
      type: String,
      default: ""
    },
    nominalValue: {
      type: Number,
      required: true
    },
    lowerTolerance: {
      type: Number,
      required: true,
      min: 0
    },
    upperTolerance: {
      type: Number,
      required: true,
      min: 0
    },
    warningThreshold: {
      type: Number,
      default: 80,
      min: 0,
      max: 100
    },
    actualValue: {
      type: Number,
      required: true
    },
    result: {
      type: String,
      enum: ["pass", "fail", "warning"],
      required: true
    },
    remarks: {
      type: String,
      default: "",
      trim: true
    }
  },
  { _id: true }
);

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
    parameters: {
      type: [inspectionParameterResultSchema],
      validate: {
        validator: parameters => parameters.length > 0,
        message: "An inspection must contain at least one parameter."
      }
    },
    overallResult: {
      type: String,
      enum: ["pass", "fail", "warning"],
      required: true,
      index: true
    },
    notes: {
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
  { timestamps: true }
);

module.exports = mongoose.model("Inspection", inspectionSchema);
