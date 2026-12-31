import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { disconnectAgent, useAgentStore } from "../src/agent/agent-store";
import { findOpencode, programFolders } from "../src/agent/find-opencode";
import { fakeOpencode } from "./utils/fake-opencode";
import { createTempProject } from "./utils/temp-project";

describe("connection to opencode", () => {
  const agent = () => useAgentStore.getState();
  let fake: ReturnType<typeof fakeOpencode>;
  let project: string;

  const isRunning = () => {
    try {
      return process.kill(fake.pid(), 0);
    } catch {
      return false;
    }
  };
  const waitFor = async (isReady: () => boolean) => {
    for (let i = 0; i < 60 && !isReady(); i++) await Bun.sleep(50);
    expect(isReady()).toBe(true);
  };

  beforeEach(() => {
    disconnectAgent();
    project = fs.realpathSync(createTempProject());
    fake = fakeOpencode();
  });
  afterEach(() => {
    disconnectAgent();
    fake.restore();
    fs.rmSync(project, { recursive: true, force: true });
  });

  it("waits for the models, sorts them, and chooses the one opencode is configured for", async () => {
    const connecting = agent().connect(project);
    expect(agent()).toMatchObject({ status: "connecting", root: project });
    await connecting;
    expect(agent()).toMatchObject({ status: "connected", error: null, modelKey: "acme/b" });
    expect(agent().models).toEqual([
      { key: "acme/a", name: "Alpha", provider: "Acme" },
      { key: "acme/b", name: "Beta", provider: "Acme" },
      { key: "zed/z1", name: "Zeta", provider: "zed" },
    ]);
  });

  it("keeps the chosen model when it connects again, and ends the first server", async () => {
    await agent().connect(project);
    agent().selectModel("zed/z1");
    const first = fake.pid();
    await agent().connect(project);
    expect(agent().modelKey).toBe("zed/z1");
    expect(fake.pid()).not.toBe(first);
    expect(() => process.kill(first, 0)).toThrow();
  });

  it("only finishes the last of two attempts", async () => {
    await Promise.all([agent().connect("/"), agent().connect(project)]);
    expect(agent()).toMatchObject({ status: "connected", root: project, error: null });
  });

  it("says why opencode did not start", async () => {
    process.env.FAKE_OPENCODE = "broken";
    await agent().connect(project);
    expect(agent()).toMatchObject({ status: "disconnected", error: "opencode ended: Error: bad config" });
  });

  it("connects without models if there are none", async () => {
    process.env.FAKE_OPENCODE = "empty";
    await agent().connect(project);
    expect(agent()).toMatchObject({ status: "connected", models: [], modelKey: null });
  }, 15_000);

  it("notices when opencode ends", async () => {
    await agent().connect(project);
    process.kill(fake.pid());
    await waitFor(() => agent().status === "disconnected");
    expect(agent()).toMatchObject({ error: "opencode has stopped.", models: [] });
  });

  it("ends opencode when it disconnects", async () => {
    await agent().connect(project);
    expect(isRunning()).toBe(true);
    disconnectAgent();
    await waitFor(() => !isRunning());
    expect(agent()).toMatchObject({ status: "disconnected", error: null });
  });

  it("also looks for opencode where installers put it", () => {
    process.env.PATH = "/nowhere";
    expect(findOpencode(programFolders([]))).toBeNull();
    expect(findOpencode(programFolders([fake.folder]))).toBe(path.join(fake.folder, "opencode"));
  });
});
