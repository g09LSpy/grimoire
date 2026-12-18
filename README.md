# Grimoire

A single-owner fantasy campaign journal and manual cartography app. Starts empty. No AI generation, external libraries or analytics. The front end is index.html with inline CSS and JavaScript. The Python server serves only named assets and a revision-checked journal endpoint.

## Run

Use Python 3.10+ as an unprivileged user in a writable private folder. On Windows PowerShell, run these commands from the repository directory.

```powershell
$env:GRIMOIRE_PASSWORD = (Get-Credential -UserName dm -Message 'Choose a unique password of at least 16 characters').GetNetworkCredential().Password
python Grimoire.py
```

On Linux in Bash (including Debian LXC)

```bash
read -rsp 'Password (16+ characters): ' GRIMOIRE_PASSWORD
export GRIMOIRE_PASSWORD
python3 Grimoire.py
```

Open http://127.0.0.1:8787 and log in as dm. Use the same password when restarting. For Android and Windows on the same journal, configure a private authenticated HTTPS reverse proxy on the same host, forwarding the whole origin to localhost port 8787 with Authorization preserved. Keep private, never expose the development server directly. Use Install Grimoire or the browser install menu. Opening requires a connection. Local data persists per browser and origin.

## Data

Enable Sync now on your main device first, then connect a second device. Sync uses one entire journal, no automatic merging. Back up before replacing/importing a journal. Export JSON before switching hosts, import on the new host and then enable sync. Keep journal.json and exports private. Avoid large images as local storage is limited. The Python server accepts up to 25 MB per write. Never serve this directory as a static public folder.

## Smoke tests

Run node test.cjs with Node 22+ for simulated DOM and storage tests. Verify device installation, printing and sync separately.
