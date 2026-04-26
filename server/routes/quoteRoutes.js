const express = require('express');
const router  = express.Router();
const { body } = require('express-validator');
const { validate }            = require('../middleware/validateMiddleware');
const { protect, restrictTo } = require('../middleware/authMiddleware');
const { submitQuote, getAllQuotes, approveQuote, rejectQuote, pricePreview } = require('../controllers/quoteController');

// Public — anyone can submit a quote
// Public: get price estimate before submitting
router.get('/price-preview', pricePreview);

router.post('/', [
  body('from_location').notEmpty().withMessage('Pickup location required'),
  body('to_location').notEmpty().withMessage('Delivery location required'),
  body('cargo_type').notEmpty().withMessage('Cargo type required'),
  body('weight_tonnes').isFloat({ min: 0.001 }).withMessage('Weight must be at least 1 KG'),
  body('customer_name').notEmpty().withMessage('Name required'),
  body('customer_email').isEmail().withMessage('Valid email required'),
  validate,
], submitQuote);

// Admin only
router.use(protect, restrictTo('admin'));
router.get('/', getAllQuotes);
router.patch('/:id/approve', approveQuote);
router.patch('/:id/reject',  rejectQuote);

module.exports = router;
