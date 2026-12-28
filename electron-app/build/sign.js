// electron-builder calls this for every Windows file it signs: the app EXE, the DLLs and .node
// files named in win.signExts, the NSIS uninstaller and installer, the portable EXE and the MSI.
// It runs before electron-builder hashes the installers for latest.yml, so the update feed
// matches the signed files.
//
// It signs with ../../scripts/sign-windows.ps1, which picks the Kainzmayer PKI certificate
// "Kurt Steven Kainzmayer – Kainzmayer Technologies" from the Windows certificate store. Its
// private key cannot be exported, so signing works only on a machine that holds it.
//
// No such certificate here: the build continues unsigned and says so, unless
// FEATHERSHOT_REQUIRE_SIGNING=1, which makes a missing certificate an error.
const { execFileSync } = require("child_process");
const path = require("path");

const script = path.join(__dirname, "..", "..", "scripts", "sign-windows.ps1");
const subject = "Kurt Steven Kainzmayer – Kainzmayer Technologies";
const required = process.env.FEATHERSHOT_REQUIRE_SIGNING === "1";

let available;
function certificateAvailable() {
  if (available !== undefined) return available;
  if (process.platform !== "win32") return (available = false);
  // The en dash is built inside PowerShell: piped or quoted, it does not survive the console code page.
  const query =
    "$n = 'Kurt Steven Kainzmayer ' + [char]0x2013 + ' Kainzmayer Technologies'; " +
    "@(Get-ChildItem Cert:\\CurrentUser\\My, Cert:\\LocalMachine\\My -ErrorAction SilentlyContinue | " +
    "Where-Object { $_.HasPrivateKey -and $_.NotAfter -gt (Get-Date) -and " +
    "$_.GetNameInfo('SimpleName', $false) -eq $n -and " +
    "($_.EnhancedKeyUsageList.ObjectId -contains '1.3.6.1.5.5.7.3.3') }).Count";
  try {
    const out = execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", query], {
      encoding: "utf8",
    });
    available = parseInt(out.trim(), 10) > 0;
  } catch {
    available = false;
  }
  if (!available) {
    const msg = `No code-signing certificate "${subject}" on this machine.`;
    if (required) throw new Error(`${msg} FEATHERSHOT_REQUIRE_SIGNING=1, so the build stops.`);
    console.warn(`  • ${msg} Building UNSIGNED.`);
  }
  return available;
}

exports.default = async function sign(configuration) {
  if (!certificateAvailable()) return;
  execFileSync(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", script,
     "-Description", "FeatherShot", "-KeepVendorSigned", configuration.path],
    { stdio: "inherit" }
  );
};
