const express = require("express");

const router = express.Router();

const {
    getCamerasByGame,
    assignCameraToGame,
    removeCameraFromGame
} = require("../controllers/gameCameraController");
const authMiddleware = require("../middleware/authMiddleware");
const roleMiddleware = require("../middleware/roleMiddleware");


// GET cameras assigned to a game
router.get(
    "/game/:gameId",
    authMiddleware,
    roleMiddleware("Admin", "Staff"),
    getCamerasByGame
);


// Assign camera to game
router.post(
    "/",
    authMiddleware,
    roleMiddleware("Admin"),
    assignCameraToGame
);


// Remove camera from game
router.delete(
    "/:id",
    authMiddleware,
    roleMiddleware("Admin"),
    removeCameraFromGame
);


module.exports = router;