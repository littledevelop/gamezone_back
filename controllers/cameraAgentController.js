
const cameraAgentService = require("../services/cameraAgentService");

cameraAgentService.agentEvents.on("command_result", ({ agentId, message }) => {
    if (message.success) {
        console.log(
            `Camera Agent ${agentId}: Command ${message.requestId} executed successfully`
        );
    } else {
        console.error(
            `Camera Agent ${agentId}: Command ${message.requestId} failed:`,
            message.message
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

        const requestId = require("crypto").randomUUID();

        const sent = cameraAgentService.sendCommandToAgent(agentId, {
            type: "command",
            requestId,
            command,
            payload
        });

        if (!sent) {
            return res.status(409).json({
                success: false,
                message: "Camera Agent is offline"
            });
        }

        return res.status(200).json({
            success: true,
            message: "Command sent to Camera Agent",
            requestId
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
    disableCameraAgent,
    activateCameraAgent,
    sendCameraCommand,
};
