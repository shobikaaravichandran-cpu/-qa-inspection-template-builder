const express = require('express');
const router = express.Router();

const Instrument = require('../models/instrument');
const { verifyToken } = require('../middleware/authMiddleware');

// GET all instruments
router.get('/', verifyToken, async (req, res) => {
  try {
    const instruments = await Instrument.find().sort({ createdAt: -1 });
    res.status(200).json(instruments);
  } catch (error) {
    res.status(500).json({
      message: 'Failed to fetch instruments',
      error: error.message
    });
  }
});

// GET one instrument by ID
router.get('/:id', verifyToken, async (req, res) => {
  try {
    const instrument = await Instrument.findById(req.params.id);

    if (!instrument) {
      return res.status(404).json({ message: 'Instrument not found' });
    }

    res.status(200).json(instrument);
  } catch (error) {
    res.status(500).json({
      message: 'Failed to fetch instrument',
      error: error.message
    });
  }
});

// CREATE instrument
router.post('/', verifyToken, async (req, res) => {
  try {
    const instrument = new Instrument(req.body);
    const savedInstrument = await instrument.save();

    res.status(201).json({
      message: 'Instrument created successfully',
      instrument: savedInstrument
    });
  } catch (error) {
    res.status(400).json({
      message: 'Failed to create instrument',
      error: error.message
    });
  }
});

// UPDATE instrument
router.put('/:id', verifyToken, async (req, res) => {
  try {
    const updatedInstrument = await Instrument.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true, runValidators: true }
    );

    if (!updatedInstrument) {
      return res.status(404).json({ message: 'Instrument not found' });
    }

    res.status(200).json({
      message: 'Instrument updated successfully',
      instrument: updatedInstrument
    });
  } catch (error) {
    res.status(400).json({
      message: 'Failed to update instrument',
      error: error.message
    });
  }
});

// DELETE instrument
router.delete('/:id', verifyToken, async (req, res) => {
  try {
    const deletedInstrument = await Instrument.findByIdAndDelete(req.params.id);

    if (!deletedInstrument) {
      return res.status(404).json({ message: 'Instrument not found' });
    }

    res.status(200).json({
      message: 'Instrument deleted successfully'
    });
  } catch (error) {
    res.status(500).json({
      message: 'Failed to delete instrument',
      error: error.message
    });
  }
});

module.exports = router;