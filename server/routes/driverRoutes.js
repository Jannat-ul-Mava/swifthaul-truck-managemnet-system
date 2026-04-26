const express = require('express');
const router  = express.Router();
const { protect, restrictTo } = require('../middleware/authMiddleware');
const { upload } = require('../utils/upload');
const {
  getAllDrivers, getDriverById, updateDriver,
  toggleDriverStatus, getMyLoads, getDriverStats, uploadDocument
} = require('../controllers/driverController');

router.use(protect);

// Driver-only routes
router.get('/my-loads',         restrictTo('driver'), getMyLoads);
router.get('/my-stats',         restrictTo('driver'), getDriverStats);
router.post('/upload-document', restrictTo('driver'), upload.single('document'), uploadDocument);
const vehicleCtrl = require('../controllers/vehicleController');

router.get   ('/my-vehicles',        protect, vehicleCtrl.getMyVehicles);
router.post  ('/my-vehicles',        protect, vehicleCtrl.addVehicle);
router.patch ('/my-vehicles/:id/primary', protect, vehicleCtrl.setPrimary);
router.delete('/my-vehicles/:id',    protect, vehicleCtrl.deleteVehicle);

// Admin-only routes
router.get('/',                 restrictTo('admin'), getAllDrivers);
router.patch('/:id/status',     restrictTo('admin'), toggleDriverStatus);

// Shared
router.get('/:id',  getDriverById);
router.patch('/:id', updateDriver);

module.exports = router;
