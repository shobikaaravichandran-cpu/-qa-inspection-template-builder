
const mongoose = require("mongoose");

const parameterSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Parameter name is required."],
      trim: true,
      maxlength: 100
    },

    description: {
      type: String,
      trim: true,
      default: ""
    },

    unit: {
      type: String,
      trim: true,
      default: ""
    },

    nominalValue: {
      type: Number,
      required: [true, "Nominal value is required."]
    },

    lowerTolerance: {
      type: Number,
      required: [true, "Lower tolerance is required."],
      min: 0
    },

    upperTolerance: {
      type: Number,
      required: [true, "Upper tolerance is required."],
      min: 0
    },

    warningThreshold: {
      type: Number,
      default: 80,
      min: 0,
      max: 100
    },

    required: {
      type: Boolean,
      default: true
    }
  },
  {
    _id: true
  }
);

const templateSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Template name is required."],
      trim: true,
      maxlength: 150
    },

    description: {
      type: String,
      trim: true,
      default: "",
      maxlength: 1000
    },

    templateCode: {
      type: String,
      required: [true, "Template code is required."],
      trim: true,
      uppercase: true,
      unique: true,
      maxlength: 50
    },

    version: {
      type: Number,
      default: 1,
      min: 1
    },

    status: {
      type: String,
      enum: ["draft", "published"],
      default: "draft",
      required: true
    },

    parameters: {
      type: [parameterSchema],
      default: []
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },

    publishedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.model("Template", templateSchema);
