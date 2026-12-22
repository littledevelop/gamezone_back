
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const http = require("http");

const cleanupExpiredVideos = require("./services/videoCleanupService");
const db = require("./config/db");

// Camera Agent service
const {
    initializeCameraAgentWebSocket
} = require("./services/cameraAgentService");

// Existing routes
const setupRoutes = require("./routes/setupRoutes");
const authRoutes = require("./routes/authRoutes");
const gameRoutes = require("./routes/gameRoutes");
const gamingStationRoutes = require("./routes/gamingStationRoutes");
const membershipTypesRoutes = require("./routes/membershipTypeRoutes");
const membershipRoutes = require("./routes/membershipRoutes");
const bookingRoutes = require("./routes/bookingRoutes");
const gameSessionRoutes = require("./routes/gameSessionRoutes");
const videoRecordingRoutes = require("./routes/videoRecordingRoutes");
const qrCodeRoutes = require("./routes/qrCodeRoutes");
const paymentRoutes = require("./routes/paymentRoutes");
const platformRoutes = require("./routes/platformRoutes");
const gameTypeRoutes = require("./routes/gameTypeRoutes");
const userRoutes = require("./routes/userRoutes");
const cameraRoutes = require("./routes/cameraRoutes");
const gameSessionPhotoRoutes = require("./routes/gameSessionPhotoRoutes");
const gameCameraRoutes = require("./routes/gameCameraRoutes");
const reelRoutes = require("./routes/reelRoutes");

// New Camera Agent routes
const cameraAgentRoutes = require("./routes/cameraAgentRoutes");

const app = express();

// Middleware
const allowedOrigins = (process.env.FRONTEND_URL || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

app.use(cors({
    origin(origin, callback) {
        if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin)) {
            return callback(null, true);
        }

        return callback(new Error("Origin not allowed"));
    },
    credentials: true,
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Home Route
app.get("/", (req, res) => {
    res.json({
        success: true,
        message: "GameZone App is Running"
    });
});

// Database test route
app.get("/api/test-db", async (req, res) => {
    try {
        const [result] = await db.query("SELECT 1 AS test");

        res.json({
            success: true,
            message: "Database is Connected Successfully!",
            database: result
        });

    } catch (error) {
        console.error("Database Test Failed:", error.message);

        res.status(500).json({
            success: false,
            message: "Database Connection Failed",
            error: error.message
        });
    }
});

// Existing API routes
app.use("/api/setup", setupRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/games", gameRoutes);
app.use("/api/gaming-stations", gamingStationRoutes);
app.use("/api/membership-types", membershipTypesRoutes);
app.use("/api/memberships", membershipRoutes);
app.use("/api/booking", bookingRoutes);
app.use("/api/game-session", gameSessionRoutes);
app.use("/api/video-recordings", videoRecordingRoutes);
app.use("/api/qr-codes", qrCodeRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/platforms", platformRoutes);
app.use("/api/game-types", gameTypeRoutes);
app.use("/api/users", userRoutes);
app.use("/api/cameras", cameraRoutes);
app.use("/api/game-cameras", gameCameraRoutes);
app.use("/api/game-session-photos", gameSessionPhotoRoutes);
app.use("/api/reels", reelRoutes);

// New Camera Agent API
app.use("/api/camera-agents", cameraAgentRoutes);

const PORT = process.env.PORT || 5000;

// Create one HTTP server for Express and WebSocket
const server = http.createServer(app);

async function startServer() {
    try {
        const connection = await db.getConnection();

        console.log("MYSQL Database Connected Successfully");

        connection.release();

        // Initialize Camera Agent WebSocket
        initializeCameraAgentWebSocket(server);

        server.listen(PORT, () => {
            console.log(`GameZone Server running on port ${PORT}`);
            console.log("Camera Agent WebSocket ready at /camera-agent");
        });

        // Run cleanup once when server starts
        cleanupExpiredVideos();

        // Check temporary reel and video QR assets every minute
        setInterval(
            cleanupExpiredVideos,
            60 * 1000
        );

    } catch (error) {
        console.error("MYSQL Connection Failed:", error.message);
        process.exit(1);
    }
}

startServer();
