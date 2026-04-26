const express = require('express');
const router  = express.Router();
const { protect, restrictTo } = require('../middleware/authMiddleware');
const { getPayments, markPaid, getPaymentSummary } = require('../controllers/paymentController');

router.get('/',           protect, getPayments);
router.get('/summary',    protect, getPaymentSummary);
router.patch('/:id/paid', protect, restrictTo('admin'), markPaid);

module.exports = router;
