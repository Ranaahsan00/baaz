// Makes the key that signs the Android app. Run it once, before the first
// release:   node scripts/android-key.mjs
//
// Android only installs an update that is signed with the same key as the app on
// the phone. Whoever loses the key can never update the app again, and whoever
// steals it can publish false updates. So: copy the folder "secrets" to a safe
// place, and never share it. Git ignores it.
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const root = path.join(import.meta.dirname, "..");
const folder = path.join(root, "secrets");
const store = path.join(folder, "baaz-android.jks");
const secret = path.join(folder, "baaz-android-password.txt");
const settings = path.join(root, "app/src-tauri/gen/android/keystore.properties");

if (fs.existsSync(store)) console.log("The key is already there; using it.");
else {
  const name = process.platform === "win32" ? "keytool.exe" : "keytool";
  const keytool = process.env.JAVA_HOME ? path.join(process.env.JAVA_HOME, "bin", name) : name;
  const password = randomBytes(24).toString("base64url");
  fs.mkdirSync(folder, { recursive: true });
  try {
    execFileSync(keytool, [
      "-genkeypair", "-storetype", "PKCS12", "-keystore", store, "-alias", "baaz", "-keyalg", "RSA", "-keysize", "4096",
      "-validity", "20000", "-dname", "CN=Baaz", "-storepass:env", "BAAZ_KEY", "-keypass:env", "BAAZ_KEY",
    ], { env: { ...process.env, BAAZ_KEY: password }, stdio: "pipe" });
  } catch (e) {
    console.error(e.code === "ENOENT" ? "Java is missing. Install a JDK 17 or newer (adoptium.net) and try again." : String(e.stderr || e.message));
    process.exit(1);
  }
  fs.writeFileSync(secret, password, { mode: 0o600 });
  console.log("Made a new key.");
}
const password = fs.readFileSync(secret, "utf8").trim();
fs.writeFileSync(settings, `storeFile=${store.replaceAll("\\", "/")}\npassword=${password}\nkeyAlias=baaz\n`);

// Give it to GitHub, where releases are built.
const give = (name, input) => execFileSync("gh", ["secret", "set", name], { cwd: root, input, stdio: ["pipe", "ignore", "pipe"] });
try {
  give("ANDROID_KEYSTORE", fs.readFileSync(store).toString("base64"));
  give("ANDROID_PASSWORD", password);
  console.log("GitHub has the key now; releases will contain the APK.");
} catch {
  console.log("GitHub does not have the key yet. Run this again after the repository is on GitHub and you are signed in with: gh auth login");
}
console.log(`Keep a copy of this folder in a safe place: ${folder}`);
