import { homedir } from "node:os";

const ROWS = 45;
const NEW_SHELL = /^\s*00:0\d\s+(ttys\d+)\s*$/;

const FIND_WINDOW = `
on run {ttyName}
  tell application "Terminal"
    repeat with candidate in windows
      try
        if (count of tabs of candidate) is 1 then
          set onlyTab to tab 1 of candidate
          if busy of onlyTab and tty of onlyTab is "/dev/" & ttyName then return id of candidate
        end if
      end try
    end repeat
  end tell
end run`;

const CLOSE_WHEN_DONE = `
on run {ttyName, windowId}
  repeat 30 times
    if (do shell script "ps -t " & ttyName & " -o pid= || true") is "" then
      tell application "Terminal"
        set finished to window id (windowId as integer)
        if (count of tabs of finished) is 1 and not (busy of tab 1 of finished) then close finished
      end tell
      return
    end if
    delay 0.1
  end repeat
end run`;

export function isOpenedByFinder(): boolean {
  return (
    Bun.isStandaloneExecutable &&
    process.platform === "darwin" &&
    process.env.TERM_PROGRAM === "Apple_Terminal" &&
    process.cwd() === homedir()
  );
}

export function newShellTty(shellPid: number): string | undefined {
  const { stdout } = Bun.spawnSync(["ps", "-o", "etime=,tty=", "-p", String(shellPid)], { env: process.env });
  return NEW_SHELL.exec(stdout.toString())?.[1];
}

export function tallerWindow(columns: number, rows: number): string {
  return rows < ROWS ? `\x1b[8;${ROWS};${columns}t` : "";
}

export async function findWindow(tty: string): Promise<string | undefined> {
  const search = Bun.spawn(["osascript", "-e", FIND_WINDOW, tty], { env: process.env, stderr: "ignore" });
  const id = (await new Response(search.stdout).text()).trim();
  return /^\d+$/.test(id) ? id : undefined;
}

export function closeWindowWhenDone(tty: string, windowId: string): void {
  Bun.spawn(["osascript", "-e", CLOSE_WHEN_DONE, tty, windowId], {
    detached: true,
    env: process.env,
    stdio: ["ignore", "ignore", "ignore"],
  }).unref();
}
