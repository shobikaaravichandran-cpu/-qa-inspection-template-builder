
const mongoose = require('mongoose');

const instrumentParameterSchema = new mongoose.Schema({
  parameterName: {
    type: String,
    required: true,
    trim: true
  },
  value: {
    type: String,
    default: ''
  },
  unit: {
    type: String,
    default: ''
  },
  description: {
    type: String,
    default: ''
  }
});

const instrumentSchema = new mongoose.Schema({
  instrumentName: {
    type: String,
    required: true,
    enum: ['Screw Gauge', 'Vernier Caliper']
  },
  description: {
    type: String,
    default: ''
  },
  measurementRange: {
    type: String,
    default: ''
  },
  leastCount: {
    type: String,
    default: ''
  },
  measuredDimensions: [{
    type: String,
    trim: true
  }],
  unit: {
    type: String,
    default: 'mm'
  },
  parameters: [instrumentParameterSchema],
  status: {
    type: String,
    enum: ['active', 'inactive'],
    default: 'active'
  }
}, { timestamps: true });

module.exports = mongoose.model('Instrument', instrumentSchema);
