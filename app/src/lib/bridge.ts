import type {
  Edit, EngineEvent, Entry, Found, GrabQuery, MediaInfo, NewDownload, Auth, Probe, Queue, Settings, Snapshot, Stats,
  Fault, Header, WhenDone,
} from "./types";

/** Everything the screens can ask for. The app answers through Tauri; the
 *  website demo answers from memory. */
export interface Api {
  snapshot(): Promise<Snapshot>;
  listen(on: (e: EngineEvent) => void): Promise<() => void>;

  add(list: NewDownload[]): Promise<string[]>;
  probe(url: string, auth?: Auth): Promise<Probe>;
  media(url: string, playlist: boolean): Promise<MediaInfo>;
  /** Abandons the running probe, media or grab request. */
  cancelLookup(): Promise<void>;
  grab(q: GrabQuery): Promise<Found[]>;
  peek(url: string): Promise<Entry[]>;
  expand(text: string): Promise<string[]>;
  readList(text: string): Promise<NewDownload[]>;
  exportList(): Promise<string>;

  start(ids: string[], force?: boolean): Promise<void>;
  pause(ids: string[]): Promise<void>;
  pauseAll(): Promise<void>;
  resumeAll(): Promise<void>;
  remove(ids: string[], deleteFiles: boolean): Promise<void>;
  restart(id: string): Promise<void>;
  relink(id: string, url: string): Promise<void>;
  edit(id: string, e: Edit): Promise<void>;
  /** Moves downloads in front of another one, or to the end of the line. */
  reorder(ids: string[], before: string | null): Promise<void>;
  missing(): Promise<string[]>;
  checksum(id: string, algo: string): Promise<string>;

  openFile(id: string): Promise<void>;
  openFolder(id: string): Promise<void>;
  shareFile(id: string): Promise<void>;
  openUrl(url: string): Promise<void>;
  pickFolder(current: string): Promise<string | null>;
  pickTextFile(): Promise<string | null>;
  saveTextFile(name: string, text: string): Promise<boolean>;
  clipboard(): Promise<string>;

  saveQueue(q: Queue): Promise<void>;
  deleteQueue(id: string): Promise<void>;
  runQueue(id: string, on: boolean): Promise<void>;
  saveSettings(s: Settings): Promise<void>;
  saveLogin(host: string, user: string, password: string): Promise<void>;
  removeLogin(host: string): Promise<void>;
  stats(days: number): Promise<Stats>;
  installTools(): Promise<void>;
  answerPair(id: string, allow: boolean): Promise<void>;
  unpair(id: string): Promise<void>;
  saveExtension(): Promise<string | null>;
  power(action: WhenDone | "cancel"): Promise<void>;
  checkUpdate(): Promise<{ version: string; url: string } | null>;

  promptGet(id: string): Promise<{ download: NewDownload; probe: Probe }>;
  promptAnswer(id: string, download: NewDownload | null): Promise<void>;
  showMain(): Promise<void>;
  /** Phones: the back button, and stepping aside while downloads go on. */
  leave(): Promise<void>;
}

async function tauri(): Promise<Api> {
  const [{ invoke }, { listen }, dialog, clip] = await Promise.all([
    import("@tauri-apps/api/core"),
    import("@tauri-apps/api/event"),
    import("@tauri-apps/plugin-dialog"),
    import("@tauri-apps/plugin-clipboard-manager"),
  ]);
  const text = [{ name: "Text", extensions: ["txt", "ef2", "json", "csv", "html"] }];
  return {
    snapshot: () => invoke("snapshot"),
    listen: (on) => listen<EngineEvent>("engine", (e) => on(e.payload)),
    add: (list) => invoke("add", { list }),
    probe: (url, auth) => invoke("probe", { url, auth }),
    media: (url, playlist) => invoke("media", { url, playlist }),
    cancelLookup: () => invoke("cancel_lookup"),
    grab: (query) => invoke("grab", { query }),
    peek: (url) => invoke("peek", { url }),
    expand: (text) => invoke("expand", { text }),
    readList: (text) => invoke("read_list", { text }),
    exportList: () => invoke("export_list"),
    start: (ids, force = false) => invoke("start", { ids, force }),
    pause: (ids) => invoke("pause", { ids }),
    pauseAll: () => invoke("pause_all"),
    resumeAll: () => invoke("resume_all"),
    remove: (ids, deleteFiles) => invoke("remove", { ids, deleteFiles }),
    restart: (id) => invoke("restart", { id }),
    relink: (id, url) => invoke("relink", { id, url }),
    edit: (id, edit) => invoke("edit", { id, edit }),
    reorder: (ids, before) => invoke("reorder", { ids, before }),
    missing: () => invoke("missing"),
    checksum: (id, algo) => invoke("checksum", { id, algo }),
    openFile: (id) => invoke("open_file", { id }),
    openFolder: (id) => invoke("open_folder", { id }),
    shareFile: (id) => invoke("share_file", { id }),
    openUrl: (url) => invoke("open_url", { url }),
    pickFolder: (defaultPath) => dialog.open({ directory: true, defaultPath }) as Promise<string | null>,
    pickTextFile: async () => {
      const path = await dialog.open({ filters: text });
      return path ? invoke("read_text_file", { path }) : null;
    },
    saveTextFile: async (name, contents) => {
      const path = await dialog.save({ defaultPath: name });
      if (path) await invoke("write_text_file", { path, contents });
      return !!path;
    },
    clipboard: () => clip.readText().catch(() => ""),
    saveQueue: (queue) => invoke("save_queue", { queue }),
    deleteQueue: (id) => invoke("delete_queue", { id }),
    runQueue: (id, on) => invoke("run_queue", { id, on }),
    saveSettings: (settings) => invoke("save_settings", { settings }),
    saveLogin: (host, user, password) => invoke("save_login", { host, user, password }),
    removeLogin: (host) => invoke("remove_login", { host }),
    stats: (days) => invoke("stats", { days }),
    installTools: () => invoke("install_tools"),
    answerPair: (id, allow) => invoke("answer_pair", { id, allow }),
    unpair: (id) => invoke("unpair", { id }),
    saveExtension: () => invoke("save_extension"),
    power: (action) => invoke("power", { action }),
    checkUpdate: () => invoke("check_update"),
    promptGet: (id) => invoke("prompt_get", { id }),
    promptAnswer: (id, download) => invoke("prompt_answer", { id, download }),
    showMain: () => invoke("show_main"),
    leave: () => invoke("leave"),
  };
}

export let api: Api;

export async function connect(): Promise<Api> {
  api = "__TAURI_INTERNALS__" in window ? await tauri() : (await import("./demo")).createDemo();
  return api;
}

/** Commands reject with an engine fault or, rarely, a plain string. */
export function toFault(e: unknown): Fault {
  if (e && typeof e === "object" && "code" in e && "message" in e) return e as Fault;
  return { code: "other", message: e instanceof Error ? e.message : String(e) };
}

export const header = (name: string, value: string): Header => ({ name, value });
