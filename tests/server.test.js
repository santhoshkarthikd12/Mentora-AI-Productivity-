const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createApp } = require("../server");

let server;
let baseUrl;
let tempDir;

test.before(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "mentora-test-"));
    const dbPath = path.join(tempDir, "test.db");

    const app = createApp({
        dbPath,
        quiet: true,
        chatRateLimit: 10,
        generateReply: async (prompt, _maxTokens, meta) => {
            if (prompt.includes("<transcript>")) {
                return "User checked in on their progress.";
            }
            assert.match(prompt, /\[USER STATE\]/);
            if (meta?.geminiKey) {
                return `BYOK reply (${meta.geminiKey.slice(0, 4)})`;
            }
            return "Stay focused on your active goals today.";
        },
        checkAIHealth: async (req) => {
            const key = req?.headers?.["x-gemini-api-key"];
            if (key) {
                return {
                    provider: "gemini",
                    model: "gemini-2.5-flash",
                    connected: true,
                    statusText: "Gemini (gemini-2.5-flash)"
                };
            }
            return {
                provider: "gemini",
                model: "gemini-2.5-flash",
                connected: false,
                statusText: "Gemini API key required"
            };
        }
    });

    await app.locals.dbReady;
    await new Promise((resolve) => {
        server = app.listen(0, "127.0.0.1", () => {
            const addr = server.address();
            baseUrl = `http://127.0.0.1:${addr.port}`;
            resolve();
        });
    });
    server._closeDb = app.locals.closeDb;
});

test.after(async () => {
    if (server) {
        await new Promise((resolve) => server.close(resolve));
        if (server._closeDb) await server._closeDb();
    }
    if (tempDir && fs.existsSync(tempDir)) {
        fs.rmSync(tempDir, { recursive: true, force: true });
    }
});

test("serves public frontend routes, enforces security headers, and blocks sensitive root files", async () => {
    const homeRes = await fetch(`${baseUrl}/`);
    assert.equal(homeRes.status, 200);
    assert.equal(homeRes.headers.get("x-content-type-options"), "nosniff");
    assert.equal(homeRes.headers.get("x-frame-options"), "DENY");
    assert.match(homeRes.headers.get("content-security-policy") || "", /script-src 'self'/);
    const homeHtml = await homeRes.text();
    assert.match(homeHtml, /Mentora/i);

    for (const sensitivePath of ["/.env", "/server.js", "/mentora.db", "/package.json"]) {
        const res = await fetch(`${baseUrl}${sensitivePath}`);
        assert.equal(res.status, 404, `Expected ${sensitivePath} to not be publicly served`);
    }
});

test("rejects cross-origin state-changing requests", async () => {
    const res = await fetch(`${baseUrl}/api/tasks`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Origin": "https://evil.example"
        },
        body: JSON.stringify({ title: "Unauthorized" })
    });
    assert.equal(res.status, 403);

    const formRes = await fetch(`${baseUrl}/api/tasks`, {
        method: "POST",
        headers: {
            "Content-Type": "application/x-www-form-urlencoded"
        },
        body: "title=CSRF"
    });
    assert.equal(formRes.status, 415);

    const emptyRes = await fetch(`${baseUrl}/api/tasks`, {
        method: "POST"
    });
    assert.equal(emptyRes.status, 400);
});

test("health endpoint reports missing key by default and connected when BYOK header is sent", async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.status, "ok");
    assert.equal(data.database, "connected");
    assert.equal(data.ai.connected, false);

    const byokRes = await fetch(`${baseUrl}/api/health`, {
        headers: { "x-gemini-api-key": "test-user-supplied-key-12345" }
    });
    assert.equal(byokRes.status, 200);
    const byokData = await byokRes.json();
    assert.equal(byokData.ai.provider, "gemini");
    assert.equal(byokData.ai.connected, true);
});

test("tasks CRUD and input validation", async () => {
    const badRes = await fetch(`${baseUrl}/api/tasks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "" })
    });
    assert.equal(badRes.status, 400);

    const badDateRes = await fetch(`${baseUrl}/api/tasks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Task", due_date: "not-a-date" })
    });
    assert.equal(badDateRes.status, 400);

    const createRes = await fetch(`${baseUrl}/api/tasks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Ship release", priority: "high", due_date: "2026-12-01" })
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    assert.equal(created.title, "Ship release");
    assert.equal(created.priority, "high");

    const patchRes = await fetch(`${baseUrl}/api/tasks/${created.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "done" })
    });
    assert.equal(patchRes.status, 200);

    const invalidIdRes = await fetch(`${baseUrl}/api/tasks/abc`, { method: "DELETE" });
    assert.equal(invalidIdRes.status, 400);

    const delRes = await fetch(`${baseUrl}/api/tasks/${created.id}`, { method: "DELETE" });
    assert.equal(delRes.status, 200);

    const missingRes = await fetch(`${baseUrl}/api/tasks/${created.id}`, { method: "DELETE" });
    assert.equal(missingRes.status, 404);
});

test("goals, habit logging, mood validation, and dashboard aggregate", async () => {
    const badMoodRes = await fetch(`${baseUrl}/api/mood`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mood: "<script>alert(1)</script>" })
    });
    assert.equal(badMoodRes.status, 400);

    const goalRes = await fetch(`${baseUrl}/api/goals`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Read 20 pages", type: "habit", frequency: "daily" })
    });
    assert.equal(goalRes.status, 201);
    const goal = await goalRes.json();

    const logRes = await fetch(`${baseUrl}/api/goals/${goal.id}/log`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note: "Morning session" })
    });
    assert.equal(logRes.status, 201);

    const moodRes = await fetch(`${baseUrl}/api/mood`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mood: "great" })
    });
    assert.equal(moodRes.status, 201);

    const dashRes = await fetch(`${baseUrl}/api/dashboard`);
    assert.equal(dashRes.status, 200);
    const dash = await dashRes.json();
    assert.ok(Array.isArray(dash.goals));
    assert.equal(dash.latestMood.mood, "great");
    assert.ok(dash.userState.totalCompletedDays >= 1);

    const delGoalRes = await fetch(`${baseUrl}/api/goals/${goal.id}`, { method: "DELETE" });
    assert.equal(delGoalRes.status, 200);
});

test("multi-turn chat persists sessions, deletes cleanly, and enforces rate limiting", async () => {
    const firstRes = await fetch(`${baseUrl}/chat`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "x-gemini-api-key": "test-user-supplied-key-12345"
        },
        body: JSON.stringify({ message: "How am I doing?" })
    });
    assert.equal(firstRes.status, 200);
    const first = await firstRes.json();
    assert.ok(first.session_id);
    assert.equal(first.reply, "BYOK reply (test)");

    const secondRes = await fetch(`${baseUrl}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: "Thanks!", session_id: first.session_id })
    });
    assert.equal(secondRes.status, 200);
    const second = await secondRes.json();
    assert.equal(second.session_id, first.session_id);

    const msgsRes = await fetch(`${baseUrl}/api/chat/sessions/${first.session_id}/messages`);
    assert.equal(msgsRes.status, 200);
    const msgs = await msgsRes.json();
    assert.equal(msgs.length, 4);

    // Exhaust remaining chatRateLimit (10 total in test app)
    let gotRateLimited = false;
    for (let i = 0; i < 12; i++) {
        const res = await fetch(`${baseUrl}/chat`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ message: `Check ${i}`, session_id: first.session_id })
        });
        if (res.status === 429) {
            gotRateLimited = true;
            assert.ok(res.headers.get("retry-after"));
            break;
        }
    }
    assert.equal(gotRateLimited, true);

    const delSessionRes = await fetch(`${baseUrl}/api/chat/sessions/${first.session_id}`, {
        method: "DELETE"
    });
    assert.equal(delSessionRes.status, 200);
});
