
const cameraAgentService = require("../services/cameraAgentService");
const db = require("../config/db");

cameraAgentService.agentEvents.on("command_result", ({ agentId, message }) => {
    if (message.success) {
        console.log(
            `Camera Agent ${agentId}: Command ${message.requestId} executed successfully`
        );
    } else {
        console.error(
            `Camera Agent ${agentId}: Command ${message.requestId} failed:`,
            message.error || message.message || "Unknown camera command error"
        );
    }
});

// =====================================================
// CREATE CAMERA AGENT
// POST /api/camera-agents
// Admin only
// =====================================================

const createCameraAgent = async (req, res) => {
    try {
        const { deviceName, siteCode } = req.body;

        if (
            !deviceName ||
            typeof deviceName !== "string" ||
            !deviceName.trim()
        ) {
            return res.status(400).json({
                success: false,
                message: "Device name is required"
            });
        }

        const agent = await cameraAgentService.createCameraAgent({
            deviceName,
            siteCode
        });

        return res.status(201).json({
            success: true,
            message: "Camera Agent created successfully. Save the device token securely; it will not be displayed again.",
            data: agent
        });

    } catch (error) {
        console.error("Create Camera Agent Error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Failed to create Camera Agent"
        });
    }
};

// =====================================================
// GET ALL CAMERA AGENTS
// GET /api/camera-agents
// Admin and Staff
// =====================================================

const getAllCameraAgents = async (req, res) => {
    try {
        const agents = await cameraAgentService.getAllCameraAgents();

        return res.status(200).json({
            success: true,
            count: agents.length,
            data: agents
        });

    } catch (error) {
        console.error("Get Camera Agents Error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch Camera Agents"
        });
    }
};

const getCameraMappings = async (req, res) => {
    try {
        const [rows] = await db.query(
            `
            SELECT
                c.id AS camera_id,
                c.camera_name,
                c.camera_code,
                c.status AS camera_status,
                cac.agent_id,
                ca.device_name AS agent_name,
                ca.site_code,
                ca.status AS agent_status,
                cac.camera_service_key,
                cac.device_camera_name,
                cac.status AS mapping_status
            FROM cameras c
            LEFT JOIN camera_agent_cameras cac
                ON cac.camera_id = c.id
            LEFT JOIN camera_agents ca
                ON ca.id = cac.agent_id
            ORDER BY c.id ASC
            `
        );
        const onlineAgentIds = new Set(
            cameraAgentService.getOnlineAgentIds()
        );

        return res.status(200).json({
            success: true,
            count: rows.length,
            data: rows.map(camera => ({
                ...camera,
                isOnline: camera.agent_id
                    ? onlineAgentIds.has(Number(camera.agent_id))
                    : false
            }))
        });
    } catch (error) {
        console.error("Get Camera Mappings Error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch Camera Agent mappings"
        });
    }
};

const upsertCameraMapping = async (req, res) => {
    try {
        const cameraId = Number(req.params.cameraId);
        const {
            agent_id: agentIdValue,
            camera_service_key: cameraServiceKey,
            device_camera_name: deviceCameraName
        } = req.body || {};
        const agentId = Number(agentIdValue);

        if (!Number.isSafeInteger(cameraId) || cameraId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid camera ID"
            });
        }

        if (!Number.isSafeInteger(agentId) || agentId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Valid agent_id is required"
            });
        }

        if (
            typeof cameraServiceKey !== "string" ||
            !/^camera_\d+$/.test(cameraServiceKey.trim())
        ) {
            return res.status(400).json({
                success: false,
                message: "camera_service_key must use the camera_N format"
            });
        }

        if (
            typeof deviceCameraName !== "string" ||
            !deviceCameraName.trim()
        ) {
            return res.status(400).json({
                success: false,
                message: "device_camera_name is required"
            });
        }

        const [cameras] = await db.query(
            `SELECT id FROM cameras WHERE id = ? AND status = 'active'`,
            [cameraId]
        );

        if (!cameras.length) {
            return res.status(404).json({
                success: false,
                message: "Active camera not found"
            });
        }

        const [agents] = await db.query(
            `SELECT id FROM camera_agents WHERE id = ? AND status = 'active'`,
            [agentId]
        );

        if (!agents.length) {
            return res.status(404).json({
                success: false,
                message: "Active Camera Agent not found"
            });
        }

        await db.query(
            `
            INSERT INTO camera_agent_cameras
                (agent_id, camera_id, camera_service_key, device_camera_name, status)
            VALUES (?, ?, ?, ?, 'active')
            ON DUPLICATE KEY UPDATE
                agent_id = VALUES(agent_id),
                camera_service_key = VALUES(camera_service_key),
                device_camera_name = VALUES(device_camera_name),
                status = 'active'
            `,
            [
                agentId,
                cameraId,
                cameraServiceKey.trim(),
                deviceCameraName.trim()
            ]
        );

        return res.status(200).json({
            success: true,
            message: "Camera Agent mapping saved successfully"
        });
    } catch (error) {
        console.error("Save Camera Mapping Error:", error.message);

        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                success: false,
                message: "That Camera Service ID is already mapped to this agent"
            });
        }

        return res.status(500).json({
            success: false,
            message: "Failed to save Camera Agent mapping"
        });
    }
};

// =====================================================
// DISABLE CAMERA AGENT
// PATCH /api/camera-agents/:id/disable
// Admin only
// =====================================================

const disableCameraAgent = async (req, res) => {
    try {
        const agentId = Number(req.params.id);

        if (!Number.isSafeInteger(agentId) || agentId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid Camera Agent ID"
            });
        }

        const disabled = await cameraAgentService.disableCameraAgent(agentId);

        if (!disabled) {
            return res.status(404).json({
                success: false,
                message: "Camera Agent not found"
            });
        }

        return res.status(200).json({
            success: true,
            message: "Camera Agent disabled successfully"
        });

    } catch (error) {
        console.error("Disable Camera Agent Error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Failed to disable Camera Agent"
        });
    }
};

// =====================================================
// ACTIVATE CAMERA AGENT
// Admin only
// =====================================================


const activateCameraAgent = async (req, res) => {
    try {
        const agentId = Number(req.params.id);

        if (!Number.isSafeInteger(agentId) || agentId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid Camera Agent ID"
            });
        }

        const activated = await cameraAgentService.activateCameraAgent(agentId);

        if (!activated) {
            return res.status(404).json({
                success: false,
                message: "Camera Agent not found or not pending"
            });
        }

        return res.status(200).json({
            success: true,
            message: "Camera Agent activated successfully"
        });

    } catch (error) {
        console.error("Activate Camera Agent Error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Failed to activate Camera Agent"
        });
    }
};


// =====================================================
// SEND COMMAND TO CAMERA AGENT
// Admin only
// =====================================================

const rotateCameraAgentToken = async (req, res) => {
    try {
        const agentId = Number(req.params.id);

        if (!Number.isSafeInteger(agentId) || agentId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid Camera Agent ID"
            });
        }

        const newToken = await cameraAgentService.rotateCameraAgentToken(agentId);

        if (!newToken) {
            return res.status(404).json({
                success: false,
                message: "Active Camera Agent not found"
            });
        }

        return res.status(200).json({
            success: true,
            message: "Camera Agent token rotated successfully.",
            data: { deviceToken: newToken }
        });
    } catch (error) {
        console.error("Rotate Camera Agent Token Error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Failed to rotate Camera Agent token"
        });
    }
};

const sendCameraCommand = async (req, res) => {
    try {
        const agentId = Number(req.params.id);
        const { command, payload } = req.body || {};

        if (!Number.isSafeInteger(agentId) || agentId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid Camera Agent ID"
            });
        }

        const allowedCommands = [
            "start_recording",
            "capture_photo",
            "stop_session"
        ];

        if (!allowedCommands.includes(command)) {
            return res.status(400).json({
                success: false,
                message: "Invalid camera command"
            });
        }

        if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
            return res.status(400).json({
                success: false,
                message: "Command payload is required"
            });
        }

        let result;

        try {
            result = await cameraAgentService.sendCommandAndWait(
                agentId,
                { command, payload }
            );
        } catch (error) {
            return res.status(
                error.message.includes("timed out") ? 504 : 409
            ).json({
                success: false,
                message: error.message
            });
        }

        if (!result.success) {
            return res.status(409).json({
                success: false,
                message: result.error || "Camera command failed",
                data: result.data || null
            });
        }

        return res.status(200).json({
            success: true,
            message: "Camera command completed",
            data: result.data || null
        });

    } catch (error) {
        console.error("Send Camera Command Error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Failed to send Camera Agent command"
        });
    }
};


module.exports = {
    createCameraAgent,
    getAllCameraAgents,
    getCameraMappings,
    upsertCameraMapping,
    disableCameraAgent,
    activateCameraAgent,
    sendCameraCommand,
    rotateCameraAgentToken,
};
