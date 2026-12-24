const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const http = require("node:http");
const test = require("node:test");
const WebSocket = require("ws");

const db = require("../config/db");
const cameraAgentService = require("./cameraAgentService");

const waitForMessage = (socket, predicate, timeoutMs = 2000) =>
    new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
            socket.off("message", onMessage);
            reject(new Error("Timed out waiting for WebSocket message"));
        }, timeoutMs);

        const onMessage = rawMessage => {
            const message = JSON.parse(rawMessage.toString());

            if (!predicate(message)) return;

            clearTimeout(timer);
            socket.off("message", onMessage);
            resolve(message);
        };

        socket.on("message", onMessage);
    });

test("authenticated agents receive commands and their acknowledgements", async t => {
    const originalQuery = db.query;
    const uuid = crypto.randomUUID();
    const token = crypto.randomBytes(32).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const agentId = Math.floor(Math.random() * 1000000) + 1;

    db.query = async (sql, params) => {
        if (sql.includes("FROM camera_agents") && sql.includes("device_uuid")) {
            assert.equal(params[0], uuid);
            return [[{
                id: agentId,
                device_uuid: uuid,
                device_name: "Test Agent",
                site_code: "TEST",
                device_token_hash: tokenHash,
                status: "active"
            }]];
        }

        if (sql.includes("UPDATE camera_agents")) {
            return [{ affectedRows: 1 }];
        }

        throw new Error(`Unexpected database query: ${sql}`);
    };

    const server = http.createServer();
    const webSocketServer =
        cameraAgentService.initializeCameraAgentWebSocket(server);

    t.after(async () => {
        db.query = originalQuery;

        if (webSocketServer.clients.size) {
            for (const client of webSocketServer.clients) {
                client.terminate();
            }
        }

        await new Promise(resolve => webSocketServer.close(resolve));

        if (server.listening) {
            await new Promise(resolve => server.close(resolve));
        }
    });

    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    const agent = new WebSocket(
        `ws://127.0.0.1:${address.port}/camera-agent`
    );

    await new Promise((resolve, reject) => {
        agent.once("open", resolve);
        agent.once("error", reject);
    });

    const authenticationResponse = waitForMessage(
        agent,
        message => message.type === "authenticated"
    );
    agent.send(JSON.stringify({
        type: "authenticate",
        deviceUuid: uuid,
        deviceToken: token
    }));
    assert.equal((await authenticationResponse).success, true);

    const commandResponse = waitForMessage(
        agent,
        message => message.type === "command"
    );
    const commandResult = cameraAgentService.sendCommandAndWait(
        agentId,
        {
            command: "capture_photo",
            payload: { sessionId: 12, cameraId: "camera_1" }
        },
        1000
    );

    const command = await commandResponse;
    assert.equal(command.command, "capture_photo");

    
    agent.send(JSON.stringify({
        type: "command_result",
        requestId: command.requestId,
        command: command.command,
        success: true,
        data: { success: true }
    }));

    const result = await commandResult;
assert.equal(result.success, true);
    assert.deepEqual(result.data, { success: true });

    await assert.rejects(
        cameraAgentService.sendCommandAndWait(agentId + 1, {
            command: "start_recording",
            payload: {}
        }),
        /offline/
    );
});
