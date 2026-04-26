const express = require('express');
const router  = express.Router();
const { body } = require('express-validator');
const { validate }  = require('../middleware/validateMiddleware');
const { protect }   = require('../middleware/authMiddleware');
const {
  registerDriver, login, refreshToken, logout, getMe, changePassword
} = require('../controllers/authController');

const strongPassword = body('password')
  .isLength({ min: 8 }).withMessage('Password must be at least 8 characters')
  .matches(/[A-Z]/).withMessage('Must contain an uppercase letter')
  .matches(/[0-9]/).withMessage('Must contain a number');

// Public
router.post('/register', [
  body('email').isEmail().normalizeEmail().withMessage('Valid email required'),
  body('full_name').trim().notEmpty().withMessage('Full name required'),
  body('phone').notEmpty().withMessage('Phone required'),
  body('truck_type').notEmpty().withMessage('Truck type required'),
  strongPassword,
  validate,
], registerDriver);

router.post('/login', [
  body('email').isEmail().normalizeEmail().withMessage('Valid email required'),
  body('password').notEmpty().withMessage('Password required'),
  validate,
], login);

router.post('/refresh', refreshToken);

// Protected
router.use(protect);
router.get('/me', getMe);
router.post('/logout', logout);
router.patch('/change-password', [
  body('current_password').notEmpty().withMessage('Current password required'),
  body('new_password').isLength({ min: 8 }).withMessage('New password must be at least 8 characters'),
  validate,
], changePassword);

module.exports = router;
