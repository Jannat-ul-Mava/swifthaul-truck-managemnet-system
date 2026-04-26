const express = require('express');
const router  = express.Router();
const { body } = require('express-validator');
const { validate }            = require('../middleware/validateMiddleware');
const { protect, restrictTo } = require('../middleware/authMiddleware');
const {
  getAllLoads, getLoadById, createLoad, assignDriver,
  updateLoadStatus, updateLoad, deleteLoad, getDashboardStats
} = require('../controllers/loadController');

router.use(protect);

router.get('/dashboard-stats', restrictTo('admin'), getDashboardStats);
router.get('/',  getAllLoads);
router.get('/:id', getLoadById);

router.post('/', restrictTo('admin'), [
  body('from_location').notEmpty().withMessage('Pickup location required'),
  body('to_location').notEmpty().withMessage('Delivery location required'),
  body('cargo_type').notEmpty().withMessage('Cargo type required'),
  body('weight_tonnes').isFloat({ min: 0.1 }).withMessage('Weight must be a positive number'),
  validate,
], createLoad);

router.patch('/:id/assign', restrictTo('admin'), [
  body('driver_id').notEmpty().withMessage('Driver ID required'),
  validate,
], assignDriver);

router.patch('/:id/status', [
  body('status').isIn(['pending','assigned','transit','delivered','failed']).withMessage('Invalid status'),
  body('progress').optional().isInt({ min: 0, max: 100 }),
  validate,
], updateLoadStatus);

router.patch('/:id',   restrictTo('admin'), updateLoad);
router.delete('/:id',  restrictTo('admin'), deleteLoad);

module.exports = router;
