import type { OpencodeServer } from "./opencode-server";

const POLL_MS = 250;
const MAX_WAIT_MS = 8000;

export interface AgentModel {
  /** The provider and the model, such as `anthropic/claude-opus`. */
  key: string;
  name: string;
  provider: string;
}

export interface ModelChoice {
  models: AgentModel[];
  /** The model that opencode is configured to use. */
  defaultKey: string | null;
}

interface ModelInfo {
  id: string;
  providerID: string;
  name: string;
  enabled: boolean;
}

const keyOf = ({ providerID, id }: ModelInfo) => `${providerID}/${id}`;

/**
 * Asks for the models until two answers in a row are the same. The server fills its list shortly after its
 * start, and says that there are none before.
 */
export async function loadModels(server: OpencodeServer, root: string): Promise<ModelChoice> {
  const ask = async (path: string) => {
    const answer = await server.request("GET", `${path}?location[directory]=${encodeURIComponent(root)}`);
    return (answer as { data: unknown }).data;
  };

  let infos: ModelInfo[] = [];
  for (let waited = 0; waited < MAX_WAIT_MS; waited += POLL_MS) {
    const next = ((await ask("/api/model")) as ModelInfo[]).filter((model) => model.enabled);
    const isSettled = next.length > 0 && next.length === infos.length;
    infos = next;
    if (isSettled) break;
    await Bun.sleep(POLL_MS);
  }

  const providers = (await ask("/api/provider")) as Array<{ id: string; name: string }>;
  const standard = (await ask("/api/model/default")) as ModelInfo | null;
  const providerNames = new Map(providers.map(({ id, name }) => [id, name]));
  const models = infos.map((info) => ({
    key: keyOf(info),
    name: info.name,
    provider: providerNames.get(info.providerID) ?? info.providerID,
  }));
  models.sort((a, b) => a.provider.localeCompare(b.provider) || a.name.localeCompare(b.name));
  return { models, defaultKey: standard && keyOf(standard) };
}
