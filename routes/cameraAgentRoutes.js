
const express = require("express");
const router = express.Router();

const {
    createCameraAgent,
    getAllCameraAgents,
    disableCameraAgent,
    activateCameraAgent,
    sendCameraCommand

} = require("../controllers/cameraAgentController");

const authMiddleware = require("../middleware/authMiddleware");
const roleMiddleware = require("../middleware/roleMiddleware");

// Get all Camera Agents
// Admin and Staff
router.get(
    "/",
    authMiddleware,
    roleMiddleware("Admin", "Staff"),
    getAllCameraAgents
);

// Create Camera Agent
// Admin only
router.post(
    "/",
    authMiddleware,
    roleMiddleware("Admin"),
    createCameraAgent
);

// Activate Camera Agent
// Admin only
router.patch(
    "/:id/activate",
    authMiddleware,
    roleMiddleware("Admin"),
    activateCameraAgent
);

// Disable Camera Agent
// Admin only
router.patch(
    "/:id/disable",
    authMiddleware,
    roleMiddleware("Admin"),
    disableCameraAgent
);

router.post(
    "/:id/command",
    authMiddleware,
    roleMiddleware("Admin"),
    sendCameraCommand
);

module.exports = router;
