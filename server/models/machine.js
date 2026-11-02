
const mongoose = require('mongoose');

const machineParameterSchema = new mongoose.Schema({
  parameterName: {
    type: String,
    required: true,
    trim: true
  },
  description: {
    type: String,
    default: ''
  },
  unit: {
    type: String,
    default: ''
  },
  parameterType: {
    type: String,
    enum: ['number', 'range', 'text', 'alphanumeric', 'boolean', 'ok-no'],
    default: 'number'
  },
  requirement: {
    type: String,
    default: ''
  },
  acceptanceCriteria: {
    type: String,
    default: ''
  },
  sourceCategoryId: {
    type: mongoose.Schema.Types.ObjectId,
    default: null
  }
}, { _id: true });

const machineSchema = new mongoose.Schema({
  machineName: {
    type: String,
    required: true,
    trim: true
  },
  machineCode: {
    type: String,
    required: true,
    unique: true,
    trim: true
  },
  description: {
    type: String,
    default: ''
  },
  categories: [{
    categoryName: {
      type: String,
      required: true
    },
    sourceTemplateId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Template',
      default: null
    },
    parameters: [machineParameterSchema]
  }],
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }
}, { timestamps: true });

module.exports = mongoose.model('Machine', machineSchema);
