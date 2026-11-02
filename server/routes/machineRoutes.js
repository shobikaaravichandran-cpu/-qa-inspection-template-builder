
const express = require('express');
const router = express.Router();

const Machine = require('../models/machine');
const { verifyToken } = require('../middleware/authMiddleware');

// ========================================
// CREATE MACHINE
// POST /api/machines
// ========================================
router.post('/', verifyToken, async (req, res) => {
  try {
    const {
      machineName,
      machineCode,
      description,
      categories
    } = req.body;

    if (!machineName || !machineCode) {
      return res.status(400).json({
        message: 'Machine name and machine code are required'
      });
    }

    const machine = await Machine.create({
      machineName,
      machineCode,
      description: description || '',
      categories: categories || [],
      createdBy: req.user._id
    });

    return res.status(201).json({
      message: 'Machine created successfully',
      machine
    });

  } catch (error) {
    console.error('Create machine error:', error);

    if (error.code === 11000) {
      return res.status(409).json({
        message: 'Machine code already exists'
      });
    }

    return res.status(500).json({
      message: 'Failed to create machine',
      error: error.message
    });
  }
});

// ========================================
// GET ALL MACHINES
// GET /api/machines
// ========================================
router.get('/', verifyToken, async (req, res) => {
  try {
    const machines = await Machine.find()
      .sort({ createdAt: -1 });

    return res.status(200).json(machines);

  } catch (error) {
    console.error('Fetch machines error:', error);

    return res.status(500).json({
      message: 'Failed to fetch machines',
      error: error.message
    });
  }
});

// ========================================
// GET ONE MACHINE
// GET /api/machines/:id
// ========================================
router.get('/:id', verifyToken, async (req, res) => {
  try {
    const machine = await Machine.findById(req.params.id);

    if (!machine) {
      return res.status(404).json({
        message: 'Machine not found'
      });
    }

    return res.status(200).json(machine);

  } catch (error) {
    console.error('Fetch machine error:', error);

    return res.status(400).json({
      message: 'Invalid machine ID'
    });
  }
});

// ========================================
// UPDATE MACHINE
// PUT /api/machines/:id
// ========================================
router.put('/:id', verifyToken, async (req, res) => {
  try {
    const {
      machineName,
      machineCode,
      description,
      categories
    } = req.body;

    const machine = await Machine.findByIdAndUpdate(
      req.params.id,
      {
        $set: {
          machineName,
          machineCode,
          description,
          categories
        }
      },
      {
        new: true,
        runValidators: true
      }
    );

    if (!machine) {
      return res.status(404).json({
        message: 'Machine not found'
      });
    }

    return res.status(200).json({
      message: 'Machine updated successfully',
      machine
    });

  } catch (error) {
    console.error('Update machine error:', error);

    if (error.code === 11000) {
      return res.status(409).json({
        message: 'Machine code already exists'
      });
    }

    return res.status(400).json({
      message: 'Failed to update machine',
      error: error.message
    });
  }
});

// ========================================
// DELETE MACHINE
// DELETE /api/machines/:id
// ========================================
router.delete('/:id', verifyToken, async (req, res) => {
  try {
    const machine = await Machine.findByIdAndDelete(req.params.id);

    if (!machine) {
      return res.status(404).json({
        message: 'Machine not found'
      });
    }

    return res.status(200).json({
      message: 'Machine deleted successfully'
    });

  } catch (error) {
    console.error('Delete machine error:', error);

    return res.status(400).json({
      message: 'Failed to delete machine',
      error: error.message
    });
  }
});

module.exports = router;
