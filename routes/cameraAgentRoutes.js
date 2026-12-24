
const express = require("express");
const router = express.Router();

const {
    createCameraAgent,
    getAllCameraAgents,
    getCameraMappings,
    upsertCameraMapping,
    disableCameraAgent,
    activateCameraAgent,
    sendCameraCommand,
    rotateCameraAgentToken,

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

router.get(
    "/mappings",
    authMiddleware,
    roleMiddleware("Admin", "Staff"),
    getCameraMappings
);

router.put(
    "/mappings/:cameraId",
    authMiddleware,
    roleMiddleware("Admin"),
    upsertCameraMapping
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

// Rotate Camera Agent Device Token
// Admin only
router.post(
    "/:id/rotate-token",
    authMiddleware,
    roleMiddleware("Admin"),
    rotateCameraAgentToken
);

module.exports = router;
