const crypto = require("crypto");
const db = require("../config/db");
const cameraAgentService = require("../services/cameraAgentService");

const operations = new Map();
const OPERATION_RETENTION_MS = 30 * 60 * 1000;
const CAMERA_COMMAND_TIMEOUT_MS = 650000;

const retainOperation = (operation) => {
    clearTimeout(operation.expiryTimer);
    operation.expiresAt = Date.now() + OPERATION_RETENTION_MS;
    operation.expiryTimer = setTimeout(() => {
        operations.delete(operation.id);
    }, OPERATION_RETENTION_MS);
    operation.expiryTimer.unref();
};

const removeExpiredOperation = (operationId) => {
    const operation = operations.get(operationId);

    if (operation?.expiresAt <= Date.now()) {
        clearTimeout(operation.expiryTimer);
        operations.delete(operationId);
    }
};

const runCommand = async (camera, command, payload, timeoutMs) => {
    try {
        const result = await cameraAgentService.sendCommandAndWait(
            camera.agent_id,
            { command, payload },
            timeoutMs
        );

        return {
            cameraId: Number(camera.camera_id),
            cameraName: camera.camera_name,
            agentId: Number(camera.agent_id),
            success: result.success === true,
            data: result.data || null,
            error: result.error || null
        };
    } catch (error) {
        return {
            cameraId: Number(camera.camera_id),
            cameraName: camera.camera_name,
            agentId: Number(camera.agent_id),
            success: false,
            data: null,
            error: error.message
        };
    }
};

const processOperation = async (operation, cameras, session) => {
    const { action, id: sessionId } = operation;
    let results = [];

    if (action === "stop-session") {
        const agents = Array.from(
            new Map(cameras.map(camera => [
                Number(camera.agent_id),
                camera
            ])).values()
        );

        results = await Promise.all(
            agents.map(camera => runCommand(
                camera,
                "stop_session",
                { sessionId },
                CAMERA_COMMAND_TIMEOUT_MS
            ))
        );
    } else {
        const command = action === "capture-photo"
            ? "capture_photo"
            : "start_recording";

        results = await Promise.all(
            cameras.map(camera => runCommand(
                camera,
                command,
                {
                    sessionId,
                    cameraId: camera.camera_service_key,
                    databaseCameraId: Number(camera.camera_id),
                    ...(command === "start_recording"
                        ? {
                            playerName: session.player_name || "Player",
                            gameName: session.game_name || "Game"
                        }
                        : {})
                },
                CAMERA_COMMAND_TIMEOUT_MS
            ))
        );

        if (
            command === "start_recording" &&
            results.some(result => !result.success)
        ) {
            const agents = Array.from(
                new Map(cameras.map(camera => [
                    Number(camera.agent_id),
                    camera
                ])).values()
            );

            await Promise.all(agents.map(camera =>
                runCommand(
                    camera,
                    "stop_session",
                    { sessionId },
                    CAMERA_COMMAND_TIMEOUT_MS
                )
            ));
        }
    }

    const succeeded = results.length > 0 &&
        results.every(result => result.success);

    operation.status = succeeded ? "completed" : "failed";
    operation.success = succeeded;
    operation.results = results;
    operation.error = succeeded
        ? null
        : results.find(result => !result.success)?.error ||
            "One or more camera commands failed";
    retainOperation(operation);
};

const getCameraMappingsForSession = async (sessionId) => {
    const [rows] = await db.query(
        `
        SELECT
            c.id AS camera_id,
            c.camera_name,
            c.status AS camera_status,
            gc.status AS game_mapping_status,
            cac.agent_id,
            cac.camera_service_key,
            cac.status AS agent_mapping_status,
            ca.status AS agent_status
        FROM game_sessions gs
        INNER JOIN game_cameras gc
            ON gc.game_id = gs.game_id
        INNER JOIN cameras c
            ON c.id = gc.camera_id
        LEFT JOIN camera_agent_cameras cac
            ON cac.camera_id = c.id
        LEFT JOIN camera_agents ca
            ON ca.id = cac.agent_id
        WHERE gs.id = ?
          AND gc.status = 'active'
          AND c.status = 'active'
        ORDER BY gc.is_primary DESC, c.id ASC
        `,
        [sessionId]
    );

    return rows;
};

const createCameraOperation = async (req, res) => {
    try {
        const sessionId = Number(req.params.id);
        const { action } = req.body || {};

        if (!Number.isSafeInteger(sessionId) || sessionId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid game session ID"
            });
        }

        if (!["capture-photo", "start", "stop-session"].includes(action)) {
            return res.status(400).json({
                success: false,
                message: "Invalid camera operation"
            });
        }

        const [sessions] = await db.query(
            `
            SELECT
                gs.id,
                gs.game_id,
                gs.user_id,
                gs.status,
                u.full_name AS player_name,
                g.game_name
            FROM game_sessions gs
            INNER JOIN users u ON u.id = gs.user_id
            INNER JOIN games g ON g.id = gs.game_id
            WHERE gs.id = ?
            LIMIT 1
            `,
            [sessionId]
        );

        if (!sessions.length) {
            return res.status(404).json({
                success: false,
                message: "Game session not found"
            });
        }

        const session = sessions[0];

        if (
            req.user.role_name === "Staff" &&
            Number(req.user.assigned_game_id) !== Number(session.game_id)
        ) {
            return res.status(404).json({
                success: false,
                message: "Game session not found"
            });
        }

        if (
            action === "capture-photo" &&
            session.status !== "preparing"
        ) {
            return res.status(409).json({
                success: false,
                message: "Photos can only be captured before the game starts"
            });
        }

        if (
            action === "start" &&
            session.status !== "active"
        ) {
            return res.status(409).json({
                success: false,
                message: "Only an active game session can start recording"
            });
        }

        if (
            action === "stop-session" &&
            !["active", "preparing", "cancelled"].includes(session.status)
        ) {
            return res.status(409).json({
                success: false,
                message: "This game session cannot stop camera recording"
            });
        }

        const cameras = await getCameraMappingsForSession(sessionId);

        if (!cameras.length) {
            return res.status(409).json({
                success: false,
                message: "No active cameras are assigned to this game"
            });
        }

        const invalidMappings = cameras.filter(camera =>
            !camera.agent_id ||
            camera.agent_mapping_status !== "active" ||
            camera.agent_status !== "active" ||
            !/^camera_\d+$/.test(camera.camera_service_key || "")
        );

        if (invalidMappings.length) {
            return res.status(409).json({
                success: false,
                message: "One or more assigned cameras have no active Camera Agent mapping",
                cameras: invalidMappings.map(camera => ({
                    cameraId: Number(camera.camera_id),
                    cameraName: camera.camera_name
                }))
            });
        }

        const onlineAgentIds = new Set(
            cameraAgentService.getOnlineAgentIds()
        );
        const offlineCameras = cameras.filter(camera =>
            !onlineAgentIds.has(Number(camera.agent_id))
        );

        if (offlineCameras.length) {
            return res.status(409).json({
                success: false,
                message: "Camera Agent is offline",
                cameras: offlineCameras.map(camera => ({
                    cameraId: Number(camera.camera_id),
                    cameraName: camera.camera_name
                }))
            });
        }

        const operationId = crypto.randomUUID();
        const operation = {
            id: operationId,
            sessionId,
            gameId: Number(session.game_id),
            action,
            status: "pending",
            success: null,
            results: [],
            error: null,
            expiresAt: Date.now() + OPERATION_RETENTION_MS
        };

        operations.set(operationId, operation);
        retainOperation(operation);

        processOperation(operation, cameras, session).catch(error => {
            console.error("Camera operation failed:", error.message);
            operation.status = "failed";
            operation.success = false;
            operation.error = error.message;
            retainOperation(operation);
        });

        return res.status(202).json({
            success: true,
            data: {
                operationId,
                sessionId,
                action,
                status: operation.status
            }
        });
    } catch (error) {
        console.error("Create Camera Operation Error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Failed to start camera operation"
        });
    }
};

const getCameraOperation = async (req, res) => {
    try {
        const sessionId = Number(req.params.id);
        const operationId = String(req.params.operationId || "");

        if (!Number.isSafeInteger(sessionId) || sessionId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid game session ID"
            });
        }

        const operation = operations.get(operationId);

        if (
            !operation ||
            operation.sessionId !== sessionId ||
            (
                req.user.role_name === "Staff" &&
                Number(req.user.assigned_game_id) !== operation.gameId
            )
        ) {
            return res.status(404).json({
                success: false,
                message: "Camera operation not found or expired"
            });
        }

        removeExpiredOperation(operationId);

        if (!operations.has(operationId)) {
            return res.status(404).json({
                success: false,
                message: "Camera operation not found or expired"
            });
        }

        return res.status(200).json({
            success: true,
            data: {
                operationId,
                sessionId,
                action: operation.action,
                status: operation.status,
                success: operation.success,
                results: operation.results,
                message: operation.error
            }
        });
    } catch (error) {
        console.error("Get Camera Operation Error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch camera operation"
        });
    }
};

module.exports = {
    createCameraOperation,
    getCameraOperation
};
