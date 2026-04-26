const express = require('express');
const router  = express.Router();
const { body } = require('express-validator');
const { validate }            = require('../middleware/validateMiddleware');
const { protect, restrictTo } = require('../middleware/authMiddleware');
const { submitMessage, getAllMessages, markRead } = require('../controllers/contactController');

// Public
router.post('/', [
  body('name').trim().notEmpty().withMessage('Name required'),
  body('email').isEmail().withMessage('Valid email required'),
  body('message').trim().notEmpty().withMessage('Message required'),
  validate,
], submitMessage);

// Admin only
router.use(protect, restrictTo('admin'));
router.get('/',          getAllMessages);
router.patch('/:id/read', markRead);

module.exports = router;
