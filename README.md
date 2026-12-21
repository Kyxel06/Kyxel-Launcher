# Kyxel Launcher

**An independent Minecraft Java Edition launcher for Windows 10 and Windows 11.**

Kyxel Launcher is an Electron desktop project with a cyberpunk-inspired interface. Its current source includes Microsoft sign-in flow scaffolding, Minecraft account verification requests, a Minecraft version catalog, local profiles, and mod search integrations.

> **Development status:** this project is under active development. The current release is not a complete replacement for the official Minecraft Launcher. Microsoft/Xbox/Minecraft service access for this AppID has not yet been approved, and Fabric/Forge installation and complete modpack import are not implemented.

## Current implementation

- Electron desktop application for Windows.
- Microsoft OAuth authorization-code flow with PKCE using MSAL Node and the system browser.
- Xbox Live, XSTS and Minecraft Services token exchange code.
- Minecraft entitlement and Java profile checks.
- Encrypted local MSAL cache, Minecraft session and CurseForge API key using Electron `safeStorage` when available.
- Minecraft version manifest lookup.
- Local instance/profile folders.
- Modrinth public catalog search and download.
- CurseForge catalog search and download using a user-provided API key.
- Import of `.jar` files and extraction of `.jar` files from ZIP archives.

## Not yet implemented or not yet verified

- Approval/access enablement for the registered AppID at Minecraft Services.
- End-to-end Microsoft/Xbox/Minecraft authentication on a clean Windows installation.
- Full Minecraft installation and launch validation across versions.
- Fabric and Forge installer integration.
- Complete Modrinth/CurseForge modpack manifest import, dependency resolution and profile installation.
- Automated update delivery and signed production installer.

The interface may display planned capabilities that are not yet fully implemented. Do not rely on those features until they are completed and tested.

## Requirements

- Windows 10 or Windows 11 (64-bit recommended).
- Node.js LTS and npm.
- A Microsoft account that owns Minecraft: Java Edition, for gameplay after service access is approved.
- A CurseForge API key from CurseForge, if using its catalog.

## Run from source

```powershell
npm install
npm start
```

## Build a Windows installer

```powershell
npm install
npm run dist
```

The NSIS installer is generated in `release/`. This build has not yet been signed or independently tested on a clean Windows machine.

## Microsoft authentication setup

The public Microsoft Application (client) ID currently configured for development is stored as a default in the source. A Client ID is an application identifier, not a client secret. Do not add a client secret or user password to this repository.

The app uses MSAL Node with an authorization-code + PKCE flow and a loopback redirect (`http://localhost:<dynamic-port>`). The Microsoft Entra app registration must be configured for desktop/public-client use and must match the redirect behavior. The Xbox/Minecraft service flow requires separate service-side access approval where applicable. A successful Microsoft browser consent page does **not** prove that Xbox or Minecraft Services accepted the application.

## Mod platforms

- [Modrinth](https://modrinth.com/) — public API integration.
- [CurseForge](https://www.curseforge.com/) — requires an API key supplied by the user. The key is intended to be stored locally using Electron `safeStorage`; never commit it to Git.

## Privacy and terms

- [Privacy Policy](PRIVACY.md)
- [Terms of Use](TERMS_OF_USE.md)

Kyxel Launcher does not intentionally include analytics or telemetry. It does communicate with Microsoft, Minecraft, Modrinth, CurseForge and Mojang-hosted version/asset endpoints when the user invokes related functionality. Those providers process request data under their own policies.

## Repository and releases

The GitHub repository contains source code and documentation. Packaged Windows installers should be published separately under **GitHub → Releases**, attached as release assets. Do not commit generated `.exe` installers, `node_modules`, local configuration, tokens or API keys to the source repository.

## Disclaimer

Kyxel Launcher is an independent, unofficial project and is not affiliated with, endorsed by, or sponsored by Microsoft or Mojang Studios. Minecraft and related trademarks belong to their respective owners. Modrinth and CurseForge are independent third-party services.
